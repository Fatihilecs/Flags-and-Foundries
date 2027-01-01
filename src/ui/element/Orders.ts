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
import {tr, locale} from "../../i18n/Locale";
import {mixer} from "../../audio/Mixer";
import {gameRenderer} from "../../renderer/GameRenderer";
import {Civilizations} from "../../renderer/Civilizations";
import {layoutRing, labelWithIcon} from "../foundry/Wheel";
import {byId, showSurface, burst, write} from "../foundry/Interface";
import {icon} from "../foundry/Icons";
import {mapTransformHandler} from "../../event/MapTransformHandler";
import {clientPlayer} from "../../game/player/PlayerManager";
import {gameInitRegistry, gameQuitRegistry, gameStartRegistry} from "../../game/Game";
import {gameTicker} from "../../game/GameTicker";
import {strategy, type Strategy, type Site} from "../../game/strategy/Strategy";
import {
	actions,
	buildings,
	rules,
	weapons,
	type Action,
	type Kind,
	type Weapon,
} from "../../game/strategy/Balance";
import {mapNavigationHandler} from "../../game/action/MapNavigationHandler";
import {mapActionHandler} from "../../game/action/MapActionHandler";
import {submitGameAction} from "../../network/NetworkManager";
import {StrategyPacket} from "../../network/protocol/packet/game/StrategyPacket";
import {resolveElement} from "../UIElement";
import {blockInteraction} from "../UIEventResolver";
import {drawStrategy, type Selection} from "../../renderer/StrategyMap";

const currency = new Intl.NumberFormat(locale);
const money = (value: number) => currency.format(value);
const seconds = (ticks: number) =>
	(Math.round((Math.max(0, ticks) * 10) / rules.tps) / 10).toLocaleString(locale) + tr(" sn");
const titles = {upgrade: tr("Yükselt"), remove: tr("Yık"), ship: tr("Savaş gemisi"), move: tr("Devriye"), recall: tr("Geri çağır")};
const name = (a: Action) =>
	a in buildings
		? buildings[a as Kind].name
		: a in weapons
			? weapons[a as Weapon].name
			: titles[a as keyof typeof titles];

export function initOrders() {
	const panel = resolveElement("orders"),
		body = resolveElement("orderBody"),
		title = resolveElement("orderTitle");
	const bar = resolveElement("economyBar"),
		confirm = resolveElement("confirmOrder") as HTMLButtonElement;
	const note = resolveElement("orderNote"),
		dispatch = resolveElement("dispatch");
	const canvas = resolveElement("strategyMap") as HTMLCanvasElement;
	const civ = new Civilizations(resolveElement("civilizations") as HTMLCanvasElement);
	const context = canvas.getContext("2d");
	const marker = byId("anchor");
	const wheel = resolveElement("orderWheel"),
		options = resolveElement("wheelOptions");
	const wheelTitle = resolveElement("wheelTitle"),
		state = resolveElement("wheelState");
	let anchor: {x: number; y: number} | undefined;
	blockInteraction(wheel);
	blockInteraction(panel);
	blockInteraction(bar);
	const report = document.createTextNode("");
	dispatch.append(report);
	const recall = document.createElement("button");
	recall.id = "recallTransport";
	recall.textContent = tr("Geri çağır");
	blockInteraction(recall);
	let recallId = -1;
	recall.onclick = () => {
		const id = clientPlayer.id;
		if (!strategy || gameTicker.isPaused || strategy.check(id, "recall", recallId, 0, 0)) return;
		submitGameAction(new StrategyPacket(id, actions.indexOf("recall"), recallId, 0, 0));
	};
	// Native touch clicks may follow a pinch or a drag over a button.
	// Require an uninterrupted down/up on the same button for every order.
	let pressed: EventTarget | null = null,
		px = 0,
		py = 0;
	document.addEventListener(
		"pointerdown",
		(e) => {
			pressed = e.isPrimary ? e.target : null;
			px = e.clientX;
			py = e.clientY;
		},
		true,
	);
	document.addEventListener(
		"pointermove",
		(e) => {
			if (Math.hypot(e.clientX - px, e.clientY - py) > 9) pressed = null;
		},
		true,
	);
	document.addEventListener("pointercancel", () => (pressed = null), true);
	for (const container of [panel, wheel, dispatch])
		container.addEventListener(
			"click",
			(e) => {
				if (e.detail > 0 && e.target !== pressed) e.stopImmediatePropagation();
				pressed = null;
			},
			true,
		);
	let selected: Selection | undefined,
		quote = 0,
		view = "";
	const close = () => {
		if (!wheel.hidden) marker.hidden = true;
		panel.hidden = wheel.hidden = true;
		bar.setAttribute("aria-expanded", "false");
		anchor = undefined;
		selected = undefined;
		view = "";
	};
	resolveElement("cancelOrder").onclick = close;
	resolveElement("wheelClose").onclick = close;
	const dismissWheel = () => {
		if (!wheel.hidden) close();
	};
	mapTransformHandler.move.register(dismissWheel);
	window.addEventListener("resize", dismissWheel);
	resolveElement("mapLayers").addEventListener("pointerdown", dismissWheel);
	function arrangeWheel() {
		if (!anchor || wheel.hidden) return;
		layoutRing(wheel, anchor, Array.from(options.querySelectorAll("button")));
	}
	const menu = (text: string) => {
		if (view !== "site" && view !== "build") anchor = undefined;
		panel.hidden = !!anchor;
		wheel.hidden = !anchor;
		showSurface(anchor ? wheel : panel, close);
		bar.setAttribute("aria-expanded", String(!anchor));
		if (!anchor) marker.hidden = true;
		options.replaceChildren();
		wheelTitle.textContent = text;
		state.textContent = "";
		confirm.hidden = true;
		title.textContent = text;
		body.replaceChildren();
		note.textContent = "";
		note.classList.remove("warn");
		body.scrollTop = 0;
		panel.dataset["view"] = view;
		panel.dataset["purpose"] = view === "confirm" ? "build" : view;
	};
	const option = (text: string, info: string, click: () => void, cost?: number, kind?: Kind) => {
		const el = document.createElement("button");
		el.type = "button";
		el.onclick = click;
		const glyph = kind
			? {city: "city", port: "port", fort: "post", factory: "factory", silo: "missile", sam: "sam"}[kind]
			: text === titles.remove
				? "close"
				: text === titles.upgrade
					? "plus"
					: text === titles.ship
						? "ship"
						: "missile";
		if (!wheel.hidden) {
			el.title = [text, info, kind ? seconds(buildings[kind].time) : "", cost ? money(cost) + tr(" altın") : ""]
				.filter(Boolean)
				.join(" · ");
			el.setAttribute("aria-label", el.title);
			labelWithIcon(el, glyph, text, cost === undefined ? undefined : money(cost));
			options.append(el);
		} else {
			el.className = text === titles.remove ? "row danger" : "row";
			if (kind) el.innerHTML = icon(glyph);
			const caption = document.createElement("strong");
			caption.textContent = text;
			const desc = document.createElement("span");
			desc.textContent = info + (kind ? " · " + seconds(buildings[kind].time) : "");
			el.append(caption, desc);
			if (cost !== undefined) {
				const b = document.createElement("b");
				b.textContent = money(cost);
				el.append(b);
			}
			body.append(el);
		}
	};
	function prepare(a: Action, source: number, tile: number) {
		if (!strategy) return;
		view = "confirm";
		quote = strategy.price(clientPlayer.id, a, source);
		selected = {action: a, source, tile};
		menu(name(a));
		confirm.classList.toggle("danger", a in weapons || a === "remove");
		confirm.textContent =
			(a in weapons ? tr("Fırlatmayı onayla") : a === "remove" ? tr("Yıkımı onayla") : tr("Onayla")) +
			(quote ? " · " + money(quote) + tr(" altın") : "");
		confirm.hidden = false;
		refresh(strategy);
	}
	function refresh(g: Strategy) {
		const id = clientPlayer.id;
		if (!clientPlayer.isAlive()) {
			close();
			dispatch.hidden = true;
			byId<HTMLButtonElement>("economyBar").disabled = true;
			return;
		}
		const warn = g.warnings.get(id),
			info = g.alerts.get(id);
		const loss = g.losses.get(id);
		const alert = warn && warn.end > g.now ? warn : loss && loss.end > g.now ? loss : info;
		const messages = [];
		if (
			alert &&
			alert.end > g.now &&
			(alert !== info || ![...g.contacts.keys()].some((b) => b.getPlayer().id === id))
		)
			messages.push(alert.message + (alert === warn ? " · " + seconds(alert.end - g.now) : ""));
		let target = -1;
		for (const [boat, contact] of g.contacts) {
			if (boat.getPlayer().id !== id) continue;
			const time = Math.max(0, Math.ceil((contact.hitAt - g.now) / rules.tps));
			const gun = g.world.players[contact.gun.owner].name;
			messages.push(
				gun +
					tr(" → Nakliye #") +
					String(boat.id) +
					tr(" · Can ") +
					String(boat.hp) +
					"/" +
					String(rules.transportHealth) +
					" · " +
					(time ? tr("Atışa ") + String(time) + tr(" sn") : tr("Ateş altında")) +
					(boat.returning ? tr(" · Dönüyor") : ""),
			);
			if (!boat.returning && boat.canReturn()) {
				target = boat.id;
				break;
			}
		}
		const message = messages.join("\n");
		dispatch.hidden = !message;
		dispatch.classList.toggle("danger", alert !== info || target >= 0);
		if (report.data !== message) report.data = message;
		if (target !== recallId) {
			recallId = target;
			recall.remove();
			if (target >= 0) dispatch.append(recall);
		}
		if (!selected) return;
		const {action: a, source, tile} = selected;
		const b = g.sites.get(source);
		if (view === "build" && anchor && g.world.owners[tile] !== id) {
			close();
			return;
		}
		if (view === "site") {
			if (!b || b.owner !== id) {
				close();
				return;
			}
			if (b.level !== selected.level) {
				site(g, source);
				return;
			}
			const time = b.finish ? tr("İnşaat · ") + seconds(b.finish - g.now) + tr(" kaldı") : buildings[b.kind].info;
			const slots = b.slots.map((t) => (t <= g.now ? tr("Hazır") : seconds(t - g.now)));
			if (!wheel.hidden) {
				const next = b.slots.length ? Math.min(...b.slots) : 0;
				const status = b.finish
					? seconds(b.finish - g.now)
					: b.slots.length
						? next > g.now
							? seconds(next - g.now)
							: tr("Hazır")
						: g.remaining(id)
							? seconds(g.remaining(id))
							: "";
				if (state.textContent !== status) state.textContent = status;
				state.title = time + " " + slots.join(" / ");
			}
			note.textContent =
				time +
				(slots.length ? tr("\nYuvalar · ") + slots.join(" / ") : "") +
				(g.remaining(id) ? tr("\nYıkım · ") + seconds(g.remaining(id)) : "");
			return;
		}
		if (view !== "confirm" || !a) return;
		const error =
			tile < 0
				? a in weapons
					? tr("Haritadan hedef seçin")
					: a in buildings
						? tr("Kendi toprağınızdan yer seçin")
						: tr("Denizde devriye merkezi seçin")
				: g.check(id, a, source, tile, quote);
		const pos = tile >= 0 ? ` · ${g.x(tile)}, ${g.y(tile)}` : "";
		const w = a in weapons ? weapons[a as Weapon] : undefined;
		const actionInfo = w
			? tr("İç / dış yarıçap {0} / {1} karo", w.inner, w.outer) +
				(a === "mirv" ? tr(" · En fazla {0} başlık", rules.heads) : "") +
				tr("\nKendi toprağınız da zarar görebilir.")
			: a === "remove"
				? tr("Yıkımda altın iadesi yok.")
				: a === "recall"
					? tr("Askerler kıyıya dönünce katılır.")
					: a === "upgrade" && b
						? tr("Seviye {0} · ", b.level + 1) + seconds(buildings[b.kind].time)
						: a === "move" || a === "ship"
							? tr("Devriye {0} · Menzil {1} karo", rules.patrol, rules.radar)
							: seconds(buildings[a as Kind].time) +
								" · " +
								buildings[a as Kind].info +
								tr("\nYer değiştirmek için kendi toprağınıza dokunun.");
		write(note, actionInfo + "\n" + (error || tr("Seçim uygun")) + pos);
		note.classList.toggle("warn", !!error);
		confirm.disabled = !!error || gameTicker.isPaused;
		selected.invalid = !!error;
		if (a === "mirv" && !error && !selected.heads) selected.heads = g.centers(tile);
	}
	confirm.onclick = () => {
		const g = strategy;
		if (!g || !selected?.action || gameTicker.isPaused) return;
		const {action, source, tile} = selected;
		const id = clientPlayer.id;
		if (g.check(id, action, source, tile, quote)) {
			refresh(g);
			return;
		}
		submitGameAction(new StrategyPacket(id, actions.indexOf(action), source, tile, quote));
		close();
	};
	function build(g: Strategy, tile: number) {
		view = "build";
		selected = {source: tile, tile};
		menu(tr("İnşaat"));
		for (const k of ["city", "factory", "fort", "silo", "sam", "port"] as const) {
			if (g.settings.banned.includes(k) || (k === "silo" && !g.settings.nuclear)) continue;
			if (k === "port" && tile >= 0 && g.dock(tile) < 0) continue;
			const b = buildings[k];
			option(b.name, b.info, () => prepare(k, 0, tile), g.price(clientPlayer.id, k), k);
		}
		if (!options.childElementCount && !body.childElementCount) {
			close();
			g.notice(clientPlayer.id, tr("Burada izin verilen yapı yok"));
			return;
		}
		arrangeWheel();
	}
	function site(g: Strategy, tile: number) {
		const s = g.sites.get(tile);
		if (!s || s.owner !== clientPlayer.id) {
			close();
			return;
		}
		view = "site";
		selected = {source: tile, tile, level: s.level};
		menu(buildings[s.kind].name + " · " + (s.level ? tr("Sv. {0}", s.level) : tr("Şantiye")));
		if (s.level && s.kind === "port" && !g.settings.banned.includes("ship"))
			option(tr("Savaş gemisi"), tr("Devriye merkezi seç"), () => prepare("ship", tile, -1), g.price(s.owner, "ship"));
		if (s.level && s.kind === "silo")
			for (const k of Object.keys(weapons) as Weapon[]) {
				if (g.settings.banned.includes(k)) continue;
				const w = weapons[k];
				option(w.name, tr("{0} / {1} karo", w.inner, w.outer), () => prepare(k, tile, -1), w.price);
			}
		if (!s.finish && s.kind !== "fort")
			option(
				tr("Yükselt"),
				seconds(buildings[s.kind].time),
				() => prepare("upgrade", tile, tile),
				g.price(s.owner, "upgrade", tile),
			);
		option(tr("Yık"), tr("İade yok"), () => prepare("remove", tile, tile));
		arrangeWheel();
		refresh(g);
	}
	function overview(g: Strategy) {
		view = "list";
		selected = undefined;
		menu(tr("Emir merkezi"));
		const id = clientPlayer.id;
		const focus = (t: number) => mapNavigationHandler.focus({x: g.x(t) + 0.5, y: g.y(t) + 0.5, size: 1, zoom: 12});
		const warn = g.warnings.get(id);
		if (warn && warn.end > g.now)
			option(warn.message, tr("Hedefe git"), () => {
				focus(warn.tile);
				close();
			});
		option(tr("Yeni yapı"), tr("Haritadan yer seç"), () => build(g, -1));
		for (const f of g.fleet)
			if (f.owner === id)
				option(tr("Devriye #{0}", f.id), tr("{0} / {1} can", f.hp, rules.health), () => {
					focus(f.tile);
					prepare("move", f.id, -1);
				});
		for (const b of g.world.boats())
			if (b.getPlayer().id === id)
				option(tr("Nakliye #{0}", b.id), tr("{0} asker · ", b.troops) + (b.returning ? tr("Dönüyor") : tr("Geri çağır")), () =>
					prepare("recall", b.id, 0),
				);
		for (const s of g.sites.values())
			if (s.owner === id)
				option(buildings[s.kind].name + ` · ${s.level}`, s.finish ? tr("İnşaat sürüyor") : tr("Yapıya git"), () => {
					focus(s.tile);
					site(g, s.tile);
				});
		note.textContent =
			tr("Altın · +") +
			money(rules.income * g.settings.economy) +
			tr("/sn   ·   Nakliye ") +
			`${g.world.boats().filter((b) => b.getPlayer().id === id).length}/${rules.transports}`;
	}
	bar.onclick = () => {
		if (view === "list") close();
		else if (strategy) overview(strategy);
	};
	mapActionHandler.orders = (tile, x, y) => {
		const g = strategy,
			id = clientPlayer.id;
		if (!g) return false;
		if (!clientPlayer.isAlive()) return true;
		if (view === "confirm" && selected?.action) {
			const a = selected.action;
			if (a in buildings || a in weapons || a === "move" || a === "ship") {
				selected = {action: a, tile, source: selected.source};
				refresh(g);
			}
			return true;
		}
		// Only explicit targeting consumes foreign land. A menu must let this
		// very same click continue through MapActionHandler.attackAction.
		const own = g.world.owners[tile] === id;
		if (!own && !g.world.water(tile)) {
			if (view) close();
			return false;
		}
		if (view) close();
		const map = mapNavigationHandler.globe;
		const near = (t: number) => {
			const point = map.project(g.x(t) + 0.5, g.y(t) + 0.5);
			return point ? Math.hypot(point.x - x, point.y - y) : Infinity;
		};
		if (map.zoom >= 1.5 && !own) {
			for (const f of g.fleet)
				if (f.owner === id && near(f.tile) < Math.min(100, 16 + map.zoom * 1.6)) {
					prepare("move", f.id, -1);
					return true;
				}
			for (const b of g.world.boats())
				if (b.getPlayer().id === id && near(g.at(b.getX(), b.getY())) < Math.min(100, 16 + map.zoom * 1.6)) {
					prepare("recall", b.id, 0);
					return true;
				}
		}
		if (own) {
			anchor = {x, y};
			let siteAt = g.sites.get(tile);
			if (!siteAt && map.zoom >= 1.5) {
				for (const s of g.sites.values()) {
					if (s.owner === id && near(s.tile) < Math.min(108, 12 + map.zoom * 1.9)) {
						siteAt = s;
						break;
					}
				}
			}
			if (siteAt) site(g, siteAt.tile);
			else build(g, tile);
			return true;
		}
		if (g.world.boats().filter((b) => b.getPlayer().id === id).length >= rules.transports && g.world.water(tile)) {
			g.notice(id, tr("En fazla üç nakliye gemisi"));
			return true;
		}
		return false;
	};
	let drawn = false,
		lastTick = -1,
		lastSelection: Selection | undefined,
		lastCamera = "";
	function render() {
		if (!strategy || !context) return;
		const g = strategy;
		civ.draw(g, mapNavigationHandler.globe, clientPlayer.id);
		const selection = view === "build" ? undefined : selected;
		if (!!selection !== !!lastSelection) canvas.classList.toggle("targeting", !!selection);
		const active = !!(
			selection !== undefined ||
			g.missiles.length ||
			g.interceptors.length ||
			g.blasts.length ||
			g.shots.length ||
			g.contacts.size ||
			g.supply.pockets.size ||
			g.diplomacy.marks.size ||
			(mapNavigationHandler.globe.zoom > 0.9 && (g.sites.size || g.fleet.length || g.fallout.size))
		);
		if (active) {
			const camera = mapNavigationHandler.globe;
			const key = [
				innerWidth,
				innerHeight,
				camera.longitude,
				camera.latitude,
				camera.radius,
				camera.pitch,
				selection?.invalid,
			].join(",");
			if (key !== lastCamera || selection !== lastSelection || lastTick !== g.now || !drawn) {
				drawStrategy(context, g, clientPlayer.id, selection);
				lastCamera = key;
				lastSelection = selection;
				lastTick = g.now;
			}
		} else if (drawn) {
			context.clearRect(0, 0, innerWidth, innerHeight);
			lastSelection = undefined;
		}
		drawn = active;
	}
	const completed: Site[] = [];
	function reset() {
		completed.length = 0;
		civ.reset();
		canvas.classList.remove("targeting");
		gameRenderer.overlay = undefined;
		drawn = false;
		close();
		dispatch.hidden = true;
		recall.remove();
		recallId = -1;
		lastCamera = "";
		lastSelection = undefined;
		context?.clearRect(0, 0, canvas.width, canvas.height);
	}
	gameInitRegistry.register(reset);
	gameQuitRegistry.register(reset);
	gameStartRegistry.register(() => {
		if (strategy) {
			const g = strategy;
			g.onSiteReady = (site) => {
				if (site.owner === clientPlayer.id) completed.push(site);
			};
			refresh(g);
		}
		gameRenderer.overlay = render;
	});
	gameTicker.registry.register(() => {
		const g = strategy;
		if (!g || g.now % 2) return;
		if (completed.length) {
			for (const site of completed) {
				if (site.owner !== clientPlayer.id || g.sites.get(site.tile) !== site) continue;
				mixer.play(site.kind === "factory" ? "factory" : site.kind === "port" ? "port" : "ready", .86, 0, 480);
				const point = mapNavigationHandler.globe.project(g.x(site.tile) + 0.5, g.y(site.tile) + 0.5);
				if (point && point.x >= 0 && point.y >= 0 && point.x < innerWidth && point.y < innerHeight)
					burst(point.x, point.y);
				g.notice(site.owner, buildings[site.kind].name + tr(" hazır · Sv. ") + String(site.level), 2);
			}
			completed.length = 0;
			if (view === "list") overview(g);
		}
		refresh(g);
	});
}
