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
import {tr} from "../../i18n/Locale";
import {strategy} from "../../game/strategy/Strategy";
import {count} from "../foundry/Readout";
import {commands, traits, type Command} from "../../game/strategy/Diplomacy";
import {clientPlayer} from "../../game/player/PlayerManager";
import {gameStartRegistry, gameQuitRegistry} from "../../game/Game";
import {gameTicker} from "../../game/GameTicker";
import {blockInteraction} from "../UIEventResolver";
import {mapNavigationHandler as nav} from "../../game/action/MapNavigationHandler";
import {mapActionHandler} from "../../game/action/MapActionHandler";
import {interactionManager} from "../../event/InteractionManager";
import {StrategyPacket} from "../../network/protocol/packet/game/StrategyPacket";
import {submitGameAction} from "../../network/NetworkManager";
import {layoutRing, labelWithIcon} from "../foundry/Wheel";
import {byId, closeButton, showSurface, setFlag, write} from "../foundry/Interface";
import {mapTransformHandler} from "../../event/MapTransformHandler";
import {rules} from "../../game/strategy/Balance";
import type {Diplomacy} from "../../game/strategy/Diplomacy";
import {playerNameRenderingManager as names} from "../../renderer/manager/PlayerNameRenderingManager";

export function initForeign() {
	const hud = byId("GameHudContainer");
	function element(tag: string, id: string) {
		const e = document.createElement(tag);
		e.id = id;
		e.hidden = true;
		hud.append(e);
		blockInteraction(e);
		return e;
	}
	const panel = element("section", "foreignCard"),
		wheel = element("section", "foreignWheel"),
		news = byId("worldNews");
	panel.className = "side-panel";
	wheel.className = "command-wheel";
	panel.setAttribute("aria-label", tr("Dış ilişkiler"));
	wheel.setAttribute("aria-label", tr("Diplomasi"));
	const offer = byId("offer"),
		offerInfo = byId("offerInfo"),
		offerFlag = byId<HTMLImageElement>("offerFlag");
	const accept = byId<HTMLButtonElement>("yes"),
		reject = byId<HTMLButtonElement>("no"),
		timer = byId("timer");
	const warning = element("div", "pactWarning");
	const unread = byId("unread");
	type Offer = Diplomacy["offers"][number];
	let incoming: Offer | undefined, pressed: Offer | undefined;
	offer.onpointerdown = () => {
		pressed = incoming;
	};
	offer.onpointercancel = () => {
		pressed = undefined;
	};
	function reply(event: MouseEvent, yes: boolean) {
		if (!incoming || (event.detail && pressed !== incoming) || !strategy?.diplomacy.offers.includes(incoming))
			return;
		const help = incoming.kind === "help";
		send(yes ? (help ? "support" : "accept") : help ? "refuse" : "decline", 0, incoming.from);
		update();
	}
	accept.onclick = (e) => reply(e, true);
	reject.onclick = (e) => reply(e, false);
	offerInfo.onclick = (event) => {
		if (incoming && (!event.detail || pressed === incoming)) card(incoming.from);
	};
	const btn = (parent: HTMLElement, text: string, fn: () => void) => {
		const b = document.createElement("button");
		b.className = "row";
		b.textContent = text;
		b.onclick = fn;
		parent.append(b);
		return b;
	};
	const line = (text: string) => {
		const p = document.createElement("p");
		p.textContent = text;
		panel.append(p);
		return p;
	};
	let selected = -1,
		mark = -1,
		active = false,
		read = -1;
	function close() {
		if (!wheel.hidden) byId("anchor").hidden = true;
		panel.hidden = wheel.hidden = true;
		mark = -1;
		news.setAttribute("aria-expanded", "false");
		selected = -1;
	}
	function send(cmd: Command, n = 0, other = selected) {
		const g = strategy,
			a = clientPlayer.id;
		if (!g || gameTicker.isPaused || !g.diplomacy.check(a, other, cmd, n)) {
			g?.notice(a, tr("Bu işlem şu anda yapılamıyor"));
			return;
		}
		submitGameAction(new StrategyPacket(a, 14, commands.indexOf(cmd), other, n));
		close();
	}
	function focus(id: number) {
		const g = strategy;
		if (!g) return;
		if (!g.anchors.has(id)) {
			const s = g.land.spine(id, g.world.border(id));
			if (s) g.anchors.set(id, s);
		}
		const anchor = names.getPlayerData(g.world.players[id]).getAnchor();
		if (anchor) nav.focus({...anchor, zoom: 5});
	}
	function header(text: string) {
		delete panel.dataset["purpose"];
		panel.replaceChildren();
		if (!wheel.hidden) byId("anchor").hidden = true;
		wheel.hidden = true;
		showSurface(panel, close);
		news.setAttribute("aria-expanded", "true");
		const h = document.createElement("h2");
		const title = document.createElement("strong");
		title.textContent = text;
		h.append(title);
		h.append(closeButton(close));
		panel.append(h);
		panel.scrollTop = 0;
		return h;
	}
	let revision = "";
	function changes(id: number) {
		if (!strategy) return "";
		const d = strategy.diplomacy,
			a = clientPlayer.id;
		return [
			d.allied(a, id),
			d.blocked(a, id),
			d.check(a, id, "pact"),
			d.check(a, id, "help"),
			d.check(a, id, "extend"),
			d.events.get(a)?.find((e) => e.other === id)?.time,
		].join();
	}
	function card(id: number) {
		if (!strategy) return;
		const g = strategy,
			a = clientPlayer.id,
			p = g.world.players[id],
			d = g.diplomacy;
		if (!p) return;
		selected = id;
		revision = changes(id);
		const heading = header(p.name);
		if (p.flag) {
			const img = document.createElement("img");
			img.src = "./atlas/flags/" + p.flag + ".svg";
			img.alt = p.name;
			heading.prepend(img);
		}
		line(
			tr("Lider · ") +
				p.leader +
				(g.world.bot(id) && p.flag ? "  /  " + traits[d.trait[id]] : "") +
				(g.settings.teams ? tr(" · Takım ") + String((id % g.settings.teams) + 1) : ""),
		);
		line("").id = "armyTotal";
		line("").id = "treatyTime";
		btn(panel, tr("Haritada bul"), () => focus(id));
		btn(panel, tr("Olaylar"), events);
		if (a !== id && g.settings.diplomacy) {
			for (const r of d.reasons(a, id).slice(0, 4))
				line(r.label + " " + (r.value > 0 ? "+" : "") + String(r.value));
			const action = (cmd: Command, text: string) => {
				if (!d.check(a, id, cmd)) return;
				const b = btn(panel, text, () => send(cmd));
				if (cmd === "accept" || cmd === "support") b.classList.add("hot");
				if (cmd === "decline" || cmd === "refuse") b.classList.add("danger");
			};
			action("accept", tr("Kabul et"));
			action("decline", tr("Reddet"));
			action("support", tr("Yardım gönder"));
			action("refuse", tr("Yardımı reddet"));
			action("pact", tr("İttifak öner"));
			action("extend", tr("5 dk uzat"));
			action("help", tr("Yardım iste"));
			if (d.allied(a, id)) {
				for (const kind of ["gold", "troops"] as const) {
					const max = d.cap(a, id, kind);
					const input = document.createElement("input");
					input.type = "number";
					input.inputMode = "numeric";
					input.min = "1";
					input.max = String(max);
					input.value = String(Math.min(max, kind === "gold" ? 10000 : 100));
					input.disabled = !max;
					input.setAttribute("aria-label", kind === "gold" ? tr("Altın") : tr("Asker"));
					input.onchange = () =>
						(input.value = String(Math.min(d.cap(a, id, kind), Math.max(1, Math.floor(+input.value)))));
					const row = line("");
					row.className = "gift";
					row.append(input);
					btn(row, (kind === "gold" ? tr("Altın") : tr("Asker")) + tr(" gönder · ") + count(max), () =>
						send(kind, Math.min(d.cap(a, id, kind), Math.floor(+input.value))),
					).disabled = !max;
				}
				btn(panel, tr("Hedef işaretle"), () => {
					header(tr("Ortak hedef"));
					panel.dataset["purpose"] = "position";
					mark = id;
					line(tr("Haritada ") + p.name + tr(" ile paylaşacağın hedefe dokun."));
					btn(panel, tr("İptal"), close);
				});
				if (d.remaining(a, id))
					btn(panel, tr("İttifakı boz"), () => {
						header(tr("İttifakı boz?"));
						line(tr("30 sn ihanet işareti · güven −50, diğer ülkeler −20"));
						btn(panel, tr("Bozmayı onayla"), () => send("betray")).classList.add("danger");
						btn(panel, tr("Vazgeç"), () => card(id));
					});
			}
			action("trade", tr("Sınır ticareti"));
			action("ban", tr("Ambargo"));
			action("open", tr("Ambargoyu kaldır"));
			action("peace", tr("Barış istiyorum"));
			action("thanks", tr("Teşekkürler"));
		}
		update();
	}
	function events() {
		if (!strategy) return;
		const g = strategy,
			a = clientPlayer.id;
		header(tr("Dış ilişkiler"));
		selected = -1;
		read = g.now;
		btn(panel, tr("Ülkem · ") + clientPlayer.name, () => card(a));
		const select = document.createElement("select");
		select.setAttribute("aria-label", tr("Ülke bul"));
		select.add(new Option(tr("Ülke seç…"), ""));
		for (const p of [...g.world.players].sort((x, y) => x.name.localeCompare(y.name, "tr")))
			if (p.id !== a && p.isAlive()) select.add(new Option(p.name, String(p.id)));
		select.onchange = () => {
			if (select.value) {
				focus(+select.value);
				card(+select.value);
			}
		};
		panel.append(select);
		for (const p of g.world.players) {
			const time = g.diplomacy.remaining(a, p.id);
			if (time) btn(panel, p.name + " · " + String(Math.ceil(time / rules.tps)) + tr(" sn"), () => card(p.id));
		}
		for (const e of g.diplomacy.events.get(a) ?? [])
			btn(panel, g.world.players[e.other].name + " · " + e.text, () => {
				focus(e.other);
				card(e.other);
			});
	}
	function open(x: number, y: number) {
		const g = strategy;
		if (!active || !g || gameTicker.isPaused) return false;
		const id = g.world.owners[nav.getIndex(x, y)],
			a = clientPlayer.id;
		if (!g.world.players[id]) return false;

		close();
		selected = id;
		if (id === a) {
			card(id);
			return true;
		}
		if (!g.settings.diplomacy) {
			card(id);
			return true;
		}
		const d = g.diplomacy;
		showSurface(wheel, close);
		wheel.replaceChildren();
		const items: [string, () => void][] = [
			[tr("Ülke kartı"), () => card(id)],
			[d.allied(a, id) ? tr("Yardım") : tr("İttifak"), () => card(id)],
			[tr("Ticaret"), () => send("trade")],
			[
				d.embargo.has(a * 1024 + id) ? tr("Kaldır") : tr("Ambargo"),
				() => send(d.embargo.has(a * 1024 + id) ? "open" : "ban"),
			],
			[
				tr("Mesaj"),
				() => {
					card(id);
					panel.scrollTop = panel.scrollHeight;
				},
			],
			[tr("Olaylar"), events],
		];
		const icons = ["flag", "peace", "coins", "ban", "mail", "book"];
		const buttons = items.map(([label, fn], i) => {
			const b = btn(wheel, label, fn);
			b.className = "slot";
			labelWithIcon(b, icons[i], label);
			return b;
		});
		const center = closeButton(close);
		center.className = "slot center";
		const country = g.world.players[id];
		center.append(country.name.length > 10 ? country.flag?.toUpperCase() || tr("Kapat") : country.name);
		wheel.append(center);
		layoutRing(wheel, {x, y}, buttons);
		return true;
	}
	const dismissWheel = () => {
		if (!wheel.hidden) close();
	};
	mapTransformHandler.move.register(dismissWheel);
	window.addEventListener("resize", dismissWheel);
	interactionManager.foreign = (x, y) => open(x, y);
	hud.addEventListener("contextmenu", (e) => {
		if (active) e.preventDefault();
	});
	mapActionHandler.foreign = (tile) => {
		if (mark < 0) return false;
		const id = mark;
		mark = -1;
		send("mark", tile, id);
		return true;
	};
	document.addEventListener(
		"pointerdown",
		(e) => {
			if (e.target === hud && mark < 0) {
				close();
			}
		},
		true,
	);
	news.onclick = () => {
		if (!panel.hidden) close();
		else events();
	};
	function update() {
		if (!active || !strategy) return;
		const g = strategy,
			d = g.diplomacy,
			a = clientPlayer.id;
		const expiring = d.expiring(a, 30 * rules.tps);
		warning.hidden = !expiring.length;
		if (expiring.length) write(warning, expiring.map(p =>
			p.name + " · " + tr("İttifak bitiyor · {0} sn", Math.ceil(d.remaining(a, p.id) / rules.tps))
		).join("\n"));
		const recent = d.events.get(a)?.[0];
		const next = d.offers.find((o) => o.to === a && o.end > g.now && g.world.players[o.from].isAlive());
		if (incoming !== next) {
			incoming = next;
			offer.hidden = !next;
			if (next) {
				const from = g.world.players[next.from];
				setFlag(offerFlag, from.flag);
				write(byId("offerName"), from.name);
				const kind =
					next.kind === "pact" ? tr("İttifak teklifi") : next.kind === "help" ? tr("Yardım talebi") : tr("Uzatma teklifi");
				write(byId("offerKind"), kind);
				accept.title = next.kind === "help" ? tr("Yardım gönder") : tr("Kabul et");
				accept.setAttribute("aria-label", accept.title);
				offerInfo.setAttribute("aria-label", from.name + " · " + kind);
			}
		}
		if (incoming) {
			const left = incoming.end - g.now;
			timer.style.transform = "scaleX(" + String(Math.max(0, left / 400)) + ")";
			offerInfo.title = g.world.players[incoming.from].name + " · " + String(Math.ceil(left / rules.tps)) + tr(" sn");
			const support = incoming.kind === "help";
			accept.disabled =
				!d.check(a, incoming.from, support ? "support" : "accept") ||
				(support &&
					!clientPlayer.gold &&
					Math.min(d.cap(a, incoming.from, "troops"), Math.floor(clientPlayer.getTroops() * 0.2)) < 1);
			reject.disabled = !d.check(a, incoming.from, support ? "refuse" : "decline");
		}
		const hasNews = recent && recent.time > read && g.now - recent.time < 400;
		unread.hidden = !incoming && !hasNews;
		const title = hasNews
			? g.world.players[recent.other].name + " · " + recent.text
			: g.settings.diplomacy
				? tr("Diplomasi")
				: tr("Ülkeler");
		if (news.title !== title) {
			news.title = title;
			news.setAttribute("aria-label", title);
		}
		if (panel.hidden || selected < 0) return;
		const info = panel.querySelector("#treatyTime");
		if (info) {
			const army = panel.querySelector("#armyTotal");
			if (army) write(army, tr("Asker · ") + count(g.world.players[selected].getTroops()));
			if (revision !== changes(selected)) {
				card(selected);
				return;
			}
			const b = selected,
				o = d.offers.find((v) => (v.from === a && v.to === b) || (v.to === a && v.from === b));
			write(
				info,
				(b === a
					? ""
					: tr("İlişki ") +
						String(d.score(a, b)) +
						" · " +
						(d.team(a, b)
							? tr("Takım")
							: d.remaining(a, b)
								? tr("İttifak ") + String(Math.ceil(d.remaining(a, b) / rules.tps)) + tr(" sn")
								: tr("Anlaşma yok"))) +
					(d.blocked(a, b) ? tr(" · Ambargo") : "") +
					(d.traitors.has(b) ? tr(" · İhanet") : "") +
					(o ? tr(" · Teklif ") + String(Math.ceil((o.end - g.now) / rules.tps)) + tr(" sn") : ""),
			);
		}
	}
	gameTicker.registry.register(() => {
		if (strategy && strategy.now % 5 === 0) update();
	});
	gameStartRegistry.register(() => {
		close();
		active = !!strategy && (strategy.settings.diplomacy || !!strategy.settings.nations.length);
		news.hidden = !active;
		mark = read = -1;
		offer.hidden = true;
		incoming = pressed = undefined;
		update();
		const g = strategy;
		if (g?.settings.nations.length) {
			const id = clientPlayer.id,
				s = g.land.spine(id, g.world.border(id));
			if (s) {
				g.anchors.set(id, s);
				nav.focus({...s.anchor, size: s.size, zoom: Math.min(6, Math.max(1.5, innerWidth / (4 * s.size)))});
			}
		}
	});
	gameQuitRegistry.register(() => {
		active = false;
		close();
		warning.hidden = news.hidden = offer.hidden = true;
		incoming = pressed = undefined;
	});
}
