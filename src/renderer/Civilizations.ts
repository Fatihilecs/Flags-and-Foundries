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
import {locale} from "../i18n/Locale";
import {canvasContext} from "./Canvas2D";
import {getSetting} from "../util/settings/UserSettingManager";
import {armyBox, armyCount, siteBoxes} from "./ArmyLabels";
import type {Strategy} from "../game/strategy/Strategy";
import type {GlobeProjection} from "../game/action/GlobeProjection";
import {mapDetails} from "./MapDetails";
import {graphics} from "./Graphics";

function drawCrown(ctx: CanvasRenderingContext2D, x: number, y: number) {
	ctx.save();
	ctx.lineWidth = 1;
	ctx.translate(x, y);
	ctx.fillStyle = "#ffcf55";
	ctx.strokeStyle = "#754411";
	const emblem = new Path2D("M0 2L4 5L7 0L10 5L14 2L12 11H2Z M2 9H12");
	ctx.fill(emblem);
	ctx.stroke(emblem);
	ctx.restore();
}

type Badge = {
	id: number;
	left: number;
	top: number;
	width: number;
	prefix: string;
	flagSpace: number;
	reverse: boolean;
};

export class Civilizations {
	private last = "";
	private lastArmy = -1;
	private ready = false;
	private flags = new Map<string, HTMLImageElement>();
	private order: number[] = [];
	private updated = new Map<number, number>();
	private badges: Badge[] = [];
	private ctx: CanvasRenderingContext2D;
	private army = document.createElement("canvas");
	private numbers = canvasContext(this.army);
	constructor(private canvas: HTMLCanvasElement) {
		this.ctx = canvasContext(canvas);
		this.army.id = "countryArmies";
		this.army.setAttribute("aria-hidden", "true");
		canvas.after(this.army);
	}
	reset() {
		this.last = "";
		this.lastArmy = -1;
		this.updated.clear();
		this.flags.clear();
		this.order = [];
		this.badges = [];
		mapDetails.countryRevision++;
		mapDetails.countryBoxes.length = 0;
		this.canvas.width = this.army.width = 1;
	}
	private leader = -1;
	private refresh(g: Strategy, id: number) {
		if (!this.order.length) {
			this.order = g.world.players
				.map((p) => p.id)
				.sort((a, b) => g.world.players[b].getTerritorySize() - g.world.players[a].getTerritorySize());
			g.changed.clear();
			for (const player of this.order) g.changed.add(player);
		}
		const start = performance.now();
		let budget = 10;
		for (const owner of g.changed) {
			const p = g.world.players[owner],
				old = g.anchors.get(owner);
			if (
				!p?.isAlive() ||
				!p.getTerritorySize() ||
				(!p.flag && p.getTerritorySize() < 6) ||
				(!p.flag && owner !== id && p.getTerritorySize() < 100)
			) {
				g.changed.delete(owner);
				if (g.anchors.delete(owner)) this.last = "";
				continue;
			}
			if (
				old &&
				g.now - (this.updated.get(owner) ?? -100) < 40 &&
				g.world.owners[Math.floor(old.anchor.y) * g.width + Math.floor(old.anchor.x)] === owner
			)
				continue;
			const next = g.land.spine(owner, g.world.border(owner));
			if (next) g.anchors.set(owner, next);
			else g.anchors.delete(owner);
			this.updated.set(owner, g.now);
			g.changed.delete(owner);
			this.last = "";
			if (--budget === 0 || performance.now() - start > 3) break;
		}
	}
	draw(g: Strategy, map: GlobeProjection, id: number) {
		const z = map.zoom,
			w = innerWidth,
			h = innerHeight;
		const enabled = mapDetails.civilizations && (z < 10 || g.settings.nations.length > 0);
		if (g.settings.nations.length || enabled) this.refresh(g, id);
		if (!enabled) {
			if (this.canvas.width !== 1) this.resetLayers();
			return;
		}
		if (graphics.lettering && !this.ready) {
			this.ready = true;
			void document.fonts
				.load("700 16px Georgia")
				.then(() => {
					this.last = "";
				})
				.catch(() => {});
		}
		const fill = getSetting("country-fill"),
			outline = getSetting("country-outline");
		const tick = Math.floor(g.now / 8);
		if (this.lastArmy !== tick) {
			this.leader = -1;
			let best = 0;
			for (const p of g.world.players) {
				if (!p.isAlive() || p.getTroops() <= best) continue;
				best = p.getTroops();
				this.leader = p.id;
			}
		}
		const key = [
			this.leader,
			w,
			h,
			devicePixelRatio,
			z >= 1.5 && graphics.armies ? g.siteRevision : 0,
			map.revision,
			graphics.textSize,
			graphics.lettering,
			mapDetails.night,
			mapDetails.hudRevision,
			graphics.armies,
			fill,
			outline,
			...g.diplomacy.traitors.keys(),
		].join();
		const redraw = key !== this.last;
		if (!redraw && tick === this.lastArmy) return;
		this.lastArmy = tick;
		if (redraw) {
			this.last = key;
			const scale = Math.min(devicePixelRatio, 2, Math.sqrt(1800000 / (w * h)));
			for (const ctx of [this.ctx, this.numbers]) {
				if (ctx.canvas.width !== Math.round(w * scale) || ctx.canvas.height !== Math.round(h * scale)) {
					ctx.canvas.width = Math.round(w * scale);
					ctx.canvas.height = Math.round(h * scale);
				}
				ctx.setTransform(scale, 0, 0, scale, 0, 0);
				ctx.textAlign = "center";
				ctx.textBaseline = "middle";
				ctx.lineJoin = "round";
				ctx.globalAlpha = g.settings.nations.length ? 1 : Math.min(1, 10 - z);
			}
			this.layout(g, map, id, w, h, fill, outline);
		}
		const c = this.numbers;
		c.clearRect(0, 0, w, h);
		c.font = "700 12px Barlow,sans-serif";
		for (const b of this.badges) {
			c.fillStyle = b.reverse ? "#fff9e9" : "#14262c";
			c.fillText(
				b.prefix + armyCount(g.world.players[b.id].getTroops()),
				b.left + (b.width + b.flagSpace) / 2,
				b.top + 9.5,
				b.width - b.flagSpace - 6,
			);
		}
	}
	private flag(code: string) {
		let flag = this.flags.get(code);
		if (!flag) {
			flag = new Image();
			flag.onload = () => {
				this.last = "";
			};
			flag.src = "./atlas/flags/" + code + ".svg";
			this.flags.set(code, flag);
		}
		return flag;
	}
	private resetLayers() {
		this.canvas.width = this.army.width = 1;
		mapDetails.countryRevision++;
		mapDetails.countryBoxes.length = 0;
		this.last = "";
	}
	private layout(
		g: Strategy,
		map: GlobeProjection,
		id: number,
		w: number,
		h: number,
		fill: string,
		outline: string,
	) {
		const ctx = this.ctx,
			z = map.zoom,
			boxes = mapDetails.countryBoxes;
		const structures = siteBoxes(g, map);
		ctx.clearRect(0, 0, w, h);
		mapDetails.countryRevision++;
		boxes.length = 0;
		boxes.push(...mapDetails.hudBoxes);
		this.badges = [];
		const scale = [0.82, 1, 1.22][graphics.textSize];
		for (const owner of [this.leader, ...this.order.filter(id => id !== this.leader)]) {
			const shape = g.anchors.get(owner);
			if (!shape) continue;
			const {anchor, size, span} = shape,
				p = g.world.players[owner];
			if (!p.isAlive() || g.world.owners[Math.floor(anchor.y) * g.width + Math.floor(anchor.x)] !== owner)
				continue;
			const q = map.project(anchor.x, anchor.y);
			if (!q || q.depth < 0.17 || q.x < 0 || q.x > w || q.y < 0 || q.y > h) continue;
			const x = Math.round(q.x),
				y = Math.round(q.y);
			const pixels =
				span * z * Math.max(0.32, q.depth) * Math.max(0.35, Math.cos((anchor.y / map.height - 0.5) * map.spanY));
			const area = p.getTerritorySize() * z * z * q.depth;
			const full = p.name.toLocaleUpperCase(locale);
			let text = full;
			let fs = Math.floor(Math.min(28 * scale, size * z * 0.48 * scale, pixels / (full.length * 0.82)));
			if (fs < 11 && p.flag) {
				text = p.flag.toUpperCase();
				fs = Math.floor(Math.min(14 * scale, pixels / 1.9, size * z * 0.52));
			}
			let drawn = false;
			if (fs >= 10 && y > 46 + fs / 2 && y < h - 60 - fs / 2) {
				ctx.font =
					"700 " + String(fs) + (graphics.lettering ? "px Georgia,serif" : "px Barlow,sans-serif");
				ctx.letterSpacing = graphics.lettering ? "0px" : String(Math.round(fs * 0.09)) + "px";
				const width = Math.min(pixels * 0.93, ctx.measureText(text).width),
					r = width / 2 + 3 + (owner === this.leader ? 18 : 0),
					b = fs * 0.62;
				if (
					x >= r &&
					x <= w - r &&
					!boxes.some((box) => x + r > box[0] && x - r < box[2] && y + b > box[1] && y - b < box[3])
				) {
					ctx.fillStyle = fill;
					ctx.strokeStyle = outline;
					ctx.lineWidth = Math.max(1.4, fs * (graphics.lettering ? 0.135 : 0.078));
					ctx.strokeText(text, x, y, width);
					ctx.fillText(text, x, y, width);
					if (owner === this.leader) drawCrown(ctx, x + width / 2 + 4, y - 6);
					boxes.push([x - r, y - b, x + r, y + b]);
					drawn = true;
				}
			}
			if (!graphics.armies || (area < 950 && size * z < 27 && owner !== id && owner !== this.leader)) {
				if (
					!drawn &&
					p.flag &&
					size * z >= 7 &&
					y > 60 &&
					y < h - 70 &&
					!boxes.some((box) => x + 10 > box[0] && x - 10 < box[2] && y + 8 > box[1] && y - 8 < box[3])
				) {
					const flag = this.flag(p.flag);
					if (flag.naturalWidth) ctx.drawImage(flag, x - 9, y - 7, 18, 14);
					boxes.push([x - 10, y - 8, x + 10, y + 8]);
				}
				continue;
			}
			// Flags and paper are static between camera changes. Only the
			// digits on the small transparent overlay change with army size.
			const prefix = g.diplomacy.traitors.has(owner) ? "İhanet · " : "";
			const offset = drawn ? Math.ceil(fs * 0.62) + 12 : 0;
			const crown = !drawn && owner === this.leader ? 17 : 0;
			const digits = crown + 53 + prefix.length * 6;
			let flagSpace = p.flag ? 21 : 0;
			let box = armyBox(x, y, digits + flagSpace, offset, w, h, boxes, structures);
			if (!box && flagSpace && drawn) {
				flagSpace = 0;
				box = armyBox(x, y, digits, offset, w, h, boxes, structures);
			}
			if (!box) continue;
			const [left, top] = box,
				width = digits + flagSpace;
			const reverse = owner === id || mapDetails.night;
			ctx.fillStyle = owner === id ? "#17282c" : reverse ? "rgba(32,47,56,.96)" : "rgba(249,245,228,.96)";
			ctx.fillRect(left, top, width, 18);
			ctx.lineWidth = 1;
			ctx.strokeStyle = owner === id ? "#faf2d9" : reverse ? "#889393" : "rgba(24,39,44,.28)";
			ctx.strokeRect(left + 0.5, top + 0.5, width - 1, 17);
			if (flagSpace) {
				const flag = this.flag(p.flag);
				if (flag.naturalWidth) ctx.drawImage(flag, left + 4, top + 3, 18, 12);
				else {
					ctx.font = "700 11px Barlow,sans-serif";
					ctx.letterSpacing = "0px";
					ctx.fillStyle = reverse ? "#fff9e9" : "#14262c";
					ctx.fillText(p.flag.toUpperCase(), left + 13, top + 9, 18);
				}
			}
			if (crown) {
				drawCrown(ctx, left + flagSpace + 3, top + 3);
				flagSpace += crown;
			}
			this.badges.push({id: owner, left, top, width, prefix, flagSpace, reverse});
		}
	}
}
