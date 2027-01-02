/*
The contents of this file are subject to the Common Public Attribution
License Version 1.0 (the "License"). You may not use this file except in
compliance with the License. You may obtain a copy of the License at
https://opensource.org/license/CPAL-1.0 or in LICENSE.md.
The License is based on the Mozilla Public License Version 1.1 but Sections
14 and 15 have been added to cover use of software over a computer network
and provide for limited attribution for the Original Developer. In addition,
Exhibit A has been modified to be consistent with Exhibit B.
Software distributed under the License is distributed on an "AS IS" basis,
WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License
for the specific language governing rights and limitations under the License.
The Original Code is the original Flags & Foundries community edition
software and additions by Fatihilecs. Pre-existing WarFront.io code and
other third-party portions retain their own licenses.
The Initial Developer and Original Developer is Fatihilecs.
Portions created by Fatihilecs are Copyright (c) 2027 Fatihilecs.
All Rights Reserved.
*/
import {award} from "./Medals";
import {rules} from "./Balance";
import {tr} from "../../i18n/Locale";
import {neighbors} from "./Land";
import type {Strategy} from "./Strategy";

export const commands = [
	"pact",
	"accept",
	"decline",
	"extend",
	"betray",
	"gold",
	"troops",
	"help",
	"support",
	"refuse",
	"ban",
	"open",
	"mark",
	"peace",
	"thanks",
	"trade",
] as const;
export type Command = (typeof commands)[number];
export const traits = [tr("Saldırgan"), tr("Barışçıl"), tr("Tüccar"), tr("Fırsatçı"), tr("Denizci"), tr("İntikamcı")];
const pair = (a: number, b: number) => Math.min(a, b) * 1024 + Math.max(a, b);
type Request = {from: number; to: number; end: number; kind: "pact" | "help" | "extend"; answer: number};
type Reason = {label: string; value: number; time: number};
export class Diplomacy {
	readonly pacts = new Map<number, number>();
	readonly embargo = new Set<number>();
	readonly offers: Request[] = [];
	readonly trait: number[];
	readonly events = new Map<number, {other: number; text: string; time: number}[]>();
	readonly marks = new Map<number, {from: number; tile: number; end: number}>();
	readonly traitors = new Map<number, number>();
	readonly fronts = new Map<number, Map<number, number>>();
	private memory = new Map<number, Reason[]>();
	private cooldown = new Map<number, number>();
	private contact = new Map<number, number>();
	private traders = new Map<number, number>();
	constructor(
		readonly game: Strategy,
		seed: number,
	) {
		this.trait = game.world.players.map(() => {
			seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
			return Math.floor((seed / 4294967296) * 6);
		});
	}
	get now() {
		return this.game.now;
	}
	team(a: number, b: number) {
		const n = this.game.settings.teams;
		return n > 0 && b < this.trait.length && a % n === b % n;
	}
	expiring(a: number, windowTicks: number) {
		return this.game.world.players.filter(p => {
			if (p.id === a || !p.isAlive()) return false;
			const left = this.remaining(a, p.id);
			return left > 0 && left <= windowTicks;
		});
	}
	remaining(a: number, b: number) {
		return Math.max(0, (this.pacts.get(pair(a, b)) ?? 0) - this.now);
	}
	allied(a: number, b: number) {
		return a !== b && (this.team(a, b) || this.remaining(a, b) > 0);
	}
	blocked(a: number, b: number) {
		return this.embargo.has(a * 1024 + b) || this.embargo.has(b * 1024 + a);
	}
	log(a: number, b: number, text: string) {
		if (this.game.world.bot(a)) return;
		const entries = this.events.get(a) ?? [];
		entries.unshift({other: b, text, time: this.now});
		this.events.set(a, entries.slice(0, 24));
	}
	remember(a: number, b: number, label: string, value: number) {
		if (!this.game.settings.diplomacy || a === b) return;
		const key = pair(a, b),
			list = this.memory.get(key) ?? [];
		list.unshift({label, value, time: this.now});
		this.memory.set(key, list.slice(0, 10));
	}
	reasons(a: number, b: number) {
		return (this.memory.get(pair(a, b)) ?? [])
			.map((r) => ({...r, value: Math.round(r.value * Math.max(0, 1 - (this.now - r.time) / 12000))}))
			.filter((r) => r.value);
	}
	score(a: number, b: number) {
		return Math.max(
			-100,
			Math.min(
				100,
				this.reasons(a, b).reduce((n, r) => n + r.value, 0),
			),
		);
	}
	traded(a: number, b: number) {
		if (a === b) return;
		this.traders.set(pair(a, b), this.now + 2400);
		this.remember(a, b, tr("Kârlı ticaret"), 6);
	}
	hostile(a: number, b: number) {
		if (a === b || !this.game.world.players[b]) return;
		const fronts = this.fronts.get(b) ?? new Map<number, number>();
		if (!fronts.has(a)) this.remember(a, b, tr("Saldırı"), -25);
		fronts.set(a, this.now + 600);
		this.fronts.set(b, fronts);
	}
	cap(a: number, b: number, kind: "troops" | "gold") {
		const [p, q] = [this.game.world.players[a], this.game.world.players[b]];
		return kind === "gold"
			? Math.min(67108863, p.gold)
			: Math.max(0, Math.min(p.getTroops(), q.getCapacity() - q.getTroops()));
	}
	check(a: number, b: number, cmd: Command, n = 0) {
		const g = this.game;
		if (
			!g.settings.diplomacy ||
			a === b ||
			!g.world.players[a]?.isAlive() ||
			!g.world.players[b]?.isAlive() ||
			!commands.includes(cmd) ||
			!Number.isInteger(n) ||
			n < 0 ||
			n > 67108863
		)
			return false;
		const ally = this.allied(a, b);
		const incoming = this.offers.find((o) => o.from === b && o.to === a && o.end > this.now);
		switch (cmd) {
			case "accept":
			case "decline":
				return (
					(cmd === "decline" || !this.blocked(a, b)) &&
					!!incoming &&
					incoming.kind !== "help" &&
					(incoming.kind === "pact" ? !ally : ally)
				);
			case "support":
			case "refuse":
				return incoming?.kind === "help" && ally;
			case "extend":
			case "pact":
			case "help":
				return (
					(cmd === "help"
						? ally
						: cmd === "pact"
							? !ally && !this.blocked(a, b)
							: this.remaining(a, b) > 0 && this.remaining(a, b) <= 600) &&
					!incoming &&
					!this.offers.some((o) => o.from === a && o.to === b) &&
					(this.cooldown.get((cmd === "help" ? 1048576 : 0) + a * 1024 + b) ?? 0) <= this.now
				);
			case "gold":
			case "troops":
				return ally && n > 0 && n <= this.cap(a, b, cmd);
			case "mark":
				return ally && n < g.world.owners.length;
			case "betray":
				return this.remaining(a, b) > 0;
			case "ban":
				return !this.embargo.has(a * 1024 + b);
			case "open":
				return this.embargo.has(a * 1024 + b);
			default:
				return true;
		}
	}
	act(a: number, b: number, cmd: Command, n = 0): boolean {
		if (!this.check(a, b, cmd, n)) return false;
		const g = this.game,
			key = pair(a, b),
			p = g.world.players[a],
			q = g.world.players[b];
		const both = (text: string) => {
			this.log(a, b, text);
			this.log(b, a, text);
		};
		if (cmd === "help" || cmd === "pact" || cmd === "extend") {
			this.offers.push({
				from: a,
				to: b,
				kind: cmd,
				answer: this.now + 40 + (b % 20),
				end: this.now + Math.min(400, cmd === "pact" || this.team(a, b) ? 400 : this.remaining(a, b)),
			});
			this.cooldown.set((cmd === "help" ? 1048576 : 0) + a * 1024 + b, this.now + (g.world.bot(a) ? 1800 : 400));
			both(cmd === "help" ? tr("Yardım talebi") : cmd === "extend" ? tr("Uzatma teklifi") : tr("İttifak teklifi"));
		} else if (cmd === "accept" || cmd === "decline" || cmd === "support" || cmd === "refuse") {
			const i = this.offers.findIndex((o) => o.from === b && o.to === a);
			if (cmd === "support") {
				const troops = Math.min(this.cap(a, b, "troops"), Math.floor(p.getTroops() * 0.2));
				const gold = Math.min(p.gold, 50000);
				if (!troops && !gold) return false;
				this.act(a, b, troops ? "troops" : "gold", troops || gold);
				this.remember(a, b, tr("Savaşta yardım"), 20);
			}
			this.offers.splice(i, 1);
			if (cmd === "accept") {
				const record = g.medals;
				if (record && (record.id === a || record.id === b)) {
					record.allied = true;
					award(record, record.id, "pact");
					const left = this.remaining(a,b);
					if (left > 0 && left <= 5 * rules.tps) award(record, record.id, "deadline");
				}
				this.pacts.set(key, this.now + this.remaining(a, b) + 6000);
				this.fronts.get(a)?.delete(b);
				this.fronts.get(b)?.delete(a);
				both(tr("İttifak kabul edildi"));
			} else both(cmd === "support" ? tr("Yardım ulaştı") : tr("Teklif reddedildi"));
		} else if (cmd === "betray") {
			this.pacts.delete(key);
			this.traitors.set(a, this.now + 600);
			for (const r of g.world.players)
				if (r.id !== a && r.id !== b) this.log(r.id, a, tr("İhanet · {0} ile ittifakını bozdu", q.name));
			for (const r of g.world.players)
				if (r.id !== a) this.remember(a, r.id, tr("İttifaka ihanet"), r.id === b ? -50 : -20);
			for (let i = this.offers.length - 1; i >= 0; i--)
				if (pair(this.offers[i].from, this.offers[i].to) === key) this.offers.splice(i, 1);
			both(tr("İttifak bozuldu"));
		} else if (cmd === "gold" || cmd === "troops") {
			if (cmd === "gold") {
				p.gold -= n;
				q.gold += n;
			} else {
				p.removeTroops(n);
				q.addTroops(n);
			}
			this.remember(a, b, tr("Bağış"), Math.min(12, Math.ceil(n / (cmd === "gold" ? 10000 : 100))));
			this.log(a, b, n + (cmd === "gold" ? tr(" altın") : tr(" asker")) + tr(" gönderdin"));
			this.log(b, a, n + (cmd === "gold" ? tr(" altın") : tr(" asker")) + tr(" geldi"));
		} else if (cmd === "mark") {
			this.marks.set(b, {from: a, tile: n, end: this.now + 1200});
			both(tr("Ortak hedef işaretlendi"));
		} else if (cmd === "ban") {
			this.embargo.add(a * 1024 + b);
			g.trades = g.trades.filter((d) => d.loot || pair(d.owner, d.recipient) !== key);
			this.remember(a, b, tr("Ticaret ambargosu"), -15);
			both(tr("Ambargo başladı"));
		} else if (cmd === "open") {
			this.embargo.delete(a * 1024 + b);
			both(tr("Ambargo kalktı"));
		} else {
			if (cmd === "trade") {
				const ok = g.exchange(a, b);
				g.feedback?.diplomacy(a, b, cmd, ok);
				both(
					ok
						? tr("Sınır ticareti +") + 10000 * g.settings.economy
						: tr("Ticaret için ortak sınır, güven ve 30 sn bekleme gerekli"),
				);
				return true;
			}
			const message = cmd === "peace" ? tr("Barış istiyorum") : tr("Teşekkürler");
			this.log(b, a, message);
			this.log(a, b, tr("Gönderildi · ") + message);
		}
		g.feedback?.diplomacy(a, b, cmd, true);
		return true;
	}
	choose(a: number, targets: number[]) {
		const p = this.game.world.players;
		const style = this.trait[a],
			threats = this.fronts.get(a);
		let best = -Infinity,
			target: number | null = null;
		for (const b of targets) {
			if (!p[b]?.isAlive() || this.allied(a, b)) continue;
			if (threats?.has(b)) return b;
			const relation = this.score(a, b);
			if (style === 2 && (this.traders.get(pair(a, b)) ?? 0) > this.now) continue;
			if ((style === 1 && relation >= 0) || relation > 20) continue;
			const advantage = p[a].getTroops() / Math.max(1, p[b].getTroops());
			const two = (this.fronts.get(b)?.size ?? 0) >= 2;
			const value =
				advantage + (style === 3 && two ? 4 : 0) + (style === 0 ? 0.7 : 0) - relation * (style === 5 ? 0.06 : 0.022);
			if (value > best && value > 0.7) {
				target = b;
				best = value;
			}
		}
		return target;
	}
	tick() {
		if (this.now % 10) return;
		const g = this.game;
		for (const [id, front] of this.fronts) {
			for (const [enemy, end] of front) if (end <= this.now) front.delete(enemy);
			if (!front.size) this.fronts.delete(id);
		}
		for (const [id, end] of this.traitors) if (end <= this.now) this.traitors.delete(id);
		for (const [id, m] of this.marks) if (m.end <= this.now || !this.allied(id, m.from)) this.marks.delete(id);
		for (const [key, end] of this.pacts)
			if (end <= this.now) {
				const a = Math.floor(key / 1024),
					b = key % 1024;
				this.pacts.delete(key);
				this.log(a, b, tr("İttifak süresi doldu"));
				this.log(b, a, tr("İttifak süresi doldu"));
			}
		for (const o of [...this.offers]) {
			const a = o.to,
				b = o.from;
			if (o.end <= this.now || !g.world.players[a].isAlive() || !g.world.players[b].isAlive()) {
				this.offers.splice(this.offers.indexOf(o), 1);
				this.log(b, a, tr("Teklif sona erdi"));
				continue;
			}
			if (!g.world.bot(a) || this.now < o.answer) continue;
			const yes =
				this.score(a, b) >= (this.trait[a] === 0 ? 10 : -5) && !this.blocked(a, b) && !this.traitors.has(b);
			if (o.kind === "help") {
				if (!yes || !this.act(a, b, "support")) this.act(a, b, "refuse");
			} else this.act(a, b, yes ? "accept" : "decline");
		}
		if (this.now % 20 || !g.settings.diplomacy || !g.settings.nations.length) return;
		// Stagger bilateral negotiations, without consuming the combat RNG stream.
		const agent = (this.now / 20) % g.world.players.length;
		if (agent && g.world.bot(agent) && g.world.players[agent].isAlive()) {
			const peers = new Set<number>();
			for (const t of g.world.border(agent)) {
				neighbors(t, g.width, g.world.owners.length, !!g.world.wrapSea, (n) => {
					const id = g.world.owners[n];
					if (id !== agent && id < g.world.players.length && id !== 0) peers.add(id);
				});
				if (peers.size >= 4) break;
			}
			for (const b of peers) {
				if (this.trait[agent] === 2 && g.exchange(agent, b)) break;
				if (this.allied(agent, b)) {
					if (this.fronts.has(agent) && this.act(agent, b, "help")) break;
					if (this.remaining(agent, b) <= 600 && this.act(agent, b, "extend")) break;
				} else if (
					this.score(agent, b) >= 0 &&
					(this.trait[agent] === 1 || this.trait[agent] === 2) &&
					this.act(agent, b, "pact")
				)
					break;
			}
		}
		for (const p of g.world.players) {
			const a = p.id;
			if (!g.world.bot(a) || !p.isAlive() || this.now < (this.contact.get(a) ?? 0)) continue;
			const b = 0;
			if (!g.world.players[b].isAlive() || this.score(a, b) < 0) continue;
			if (this.allied(a, b)) {
				if (this.fronts.has(a) && this.act(a, b, "help")) {
					this.contact.set(a, this.now + 2400);
					break;
				}
				if (this.remaining(a, b) <= 600 && this.act(a, b, "extend")) {
					this.contact.set(a, this.now + 1200);
					break;
				}
			} else if (this.now % 600 === 0 && (this.trait[a] === 2 || this.trait[a] === 1) && this.act(a, b, "pact")) {
				this.contact.set(a, this.now + 4800);
				break;
			}
		}
	}
}
