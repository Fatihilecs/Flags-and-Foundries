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
import {tr} from "../../i18n/Locale";
import type {Strategy} from "./Strategy";
import {neighbors} from "./Land";

type Pocket = {
	mainTile?: number;
	owner: number;
	tile: number;
	from: number;
	cut: number;
	since: number;
	deadline: number;
	arrival: number;
	route: number[];
	cells: number[];
	state: string;
};
type Attack = {id: number; tile: number; time: number; amount: number};
export class Supply {
	readonly pockets = new Map<number, Pocket[]>();
	private pressure = new Map<number, Attack[]>();
	private weak = new Set<number>();
	constructor(readonly g: Strategy) {}
	hit(id: number, owner: number, tile: number, amount: number) {
		if (!this.g.settings.siege || owner >= 65534 || owner === id) return;
		const attacks = this.pressure.get(owner) ?? [];
		const last = attacks[attacks.length - 1];
		if (last && last.id === id && this.g.now - last.time < 20 && this.g.dist(last.tile, tile) < 12) {
			last.amount += amount;
			last.time = this.g.now;
		} else attacks.push({id, tile, time: this.g.now, amount});
		if (attacks.length > 150) attacks.shift();
		this.pressure.set(owner, attacks);
	}
	private components = new Map<number, number[][]>();
	changed(tile: number, old: number, owner: number) {
		this.weak.delete(tile);
		this.components.delete(old);
		this.components.delete(owner);
	}
	isWeak(tile: number) {
		return this.weak.has(tile);
	}
	tick() {
		const g = this.g;
		if (!g.settings.siege) return;
		for (const [owner, hits] of this.pressure) {
			if ((owner + g.now) % 40 !== 0) continue;
			const active = hits.filter(
				(h) => g.now - h.time <= 1800 && g.world.players[h.id]?.isAlive() && !g.diplomacy.allied(owner, h.id),
			);
			this.pressure.set(owner, active);
			this.inspect(owner, active);
			if (!active.length) {
				this.pressure.delete(owner);
				this.components.delete(owner);
			}
		}
	}
	private inspect(owner: number, active: Attack[]) {
		const g = this.g,
			w = g.world;
		const old = this.pockets.get(owner) ?? [],
			next: Pocket[] = [];
		for (const pocket of old) for (const t of pocket.cells) this.weak.delete(t);
		this.pockets.delete(owner);
		if (!active.length || !w.players[owner].isAlive()) return;
		const border = w.border(owner);
		let islands = this.components.get(owner);
		if (!islands) {
			islands = g.land.parts(owner, border);
			this.components.set(owner, islands);
		}
		const [main, ...parts] = islands;
		if (main && old.length && g.medals?.id === owner) {
			for (const pocket of old) {
				if (pocket.mainTile !== undefined && main.includes(pocket.mainTile) && main.includes(pocket.tile)) {
					award(g.medals, owner, "corridor");
					break;
				}
			}
		}
		if (!parts.length) return;
		const sites = [...g.sites.values()].filter((s) => s.owner === owner && s.level > 0);
		const ports = sites.filter((s) => s.kind === "port" && s.dock >= 0);
		const mainPorts = new Set(ports.map((p) => p.tile));
		if (ports.length > 1) for (const t of main) mainPorts.delete(t);
		const sources = ports.filter((s) => !mainPorts.has(s.tile));
		for (const cells of parts) {
			const adjacent = new Map<number, number>();
			const edge: number[] = [];
			let open = false,
				coast = false,
				mountain = 0;
			for (const t of cells) {
				if (w.mountain?.(t)) mountain++;
				if (!border.has(t)) continue;
				edge.push(t);
				neighbors(t, g.width, w.owners.length, !!w.wrapSea, (n) => {
					const id = w.owners[n];
					if (id === owner) return;
					if (w.water(n)) {
						coast = true;
						return;
					}
					if (id >= 65534 || g.diplomacy.allied(id, owner)) open = true;
					else adjacent.set(id, n);
				});
			}
			const local = ports.filter((s) => cells.includes(s.tile));
			const hostile = (t: number) =>
				g.fleet.find(
					(f) =>
						f.hp > 0 && f.owner !== owner && !g.diplomacy.allied(owner, f.owner) && g.seaDistance(f.tile, t) < 35,
				);
			const blockade = local.map((p) => hostile(p.dock)).find(Boolean);
			if (blockade) adjacent.set(blockade.owner, blockade.tile);
			const scores = new Map<number, number>();
			for (const hit of active) {
				if (!adjacent.has(hit.id)) continue;
				if (!edge.some((t) => g.seaDistance(t, hit.tile) < 45)) continue;
				scores.set(hit.id, (scores.get(hit.id) ?? 0) + hit.amount);
			}
			const winner = [...scores].sort(([a, u], [b, v]) => v - u || a - b)[0]?.[0];
			if (winner === undefined) continue;
			const previous = old.find(
				(p) => cells.includes(p.tile) || cells.includes(p.cells[Math.floor(p.cells.length / 2)]),
			);
			const since = previous?.since ?? g.now;
			const pocket: Pocket = {
				mainTile: main[0],
				owner,
				cells,
				tile: cells[0],
				from: winner,
				since,
				cut: adjacent.get(winner)!,
				deadline: since + 1200,
				arrival: 0,
				route: [],
				state: tr("Koridor aç"),
			};
			let supplied = false;
			for (const port of local) {
				for (const source of sources) {
					const path = g.waterPath(port.dock, source.dock);
					if (!path.length) continue;
					const cut = path.find((t) => hostile(t));
					if (cut !== undefined) {
						pocket.cut = cut;
						pocket.state = tr("Ablukayı kır");
						pocket.route = path;
						continue;
					}
					const factory = sites.some((s) => s.kind === "factory" && cells.includes(s.tile));
					const train = g.trains.some(
						(d) => d.owner === owner && (d.to === source || d.to === port || d.from === port || d.from === source),
					);
					const delay = Math.ceil(
						(80 + path.length + (200 * mountain) / cells.length) /
							(port.level + source.level + (factory ? 1 : 0) + (train ? 2 : 0)),
					);
					pocket.arrival =
						previous?.route === path && previous.arrival ? Math.min(previous.arrival, g.now + delay) : g.now + delay;
					pocket.state = tr("Deniz ikmali");
					pocket.route = path;
					supplied = true;
					break;
				}
				if (supplied) break;
			}
			if (!supplied && coast && !pocket.route.length) pocket.state = tr("Ana karaya liman bağla");
			if (supplied && g.now >= pocket.arrival) {
				pocket.state = tr("İkmal ulaştı");
				pocket.since = g.now;
				pocket.deadline = g.now + 1200;
			} else if (g.now - since >= 600) {
				if (g.now >= pocket.deadline && !open && !supplied && (!coast || pocket.route.length > 0) && w.surrender) {
					w.surrender(owner, winner, cells);
					g.notice(owner, tr("Kuşatma · ") + cells.length + tr(" karo teslim oldu"));
					continue;
				}
				for (const t of cells) this.weak.add(t);
			}
			if (!previous) g.notice(owner, tr("İkmal kesildi · 30 sn · ") + pocket.state, 8);
			next.push(pocket);
		}
		if (next.length) this.pockets.set(owner, next);
	}
}
