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
import {tr} from "../i18n/Locale";
import {mapDetails} from "./MapDetails";
import {visibleSites} from "./VisibleSites";
import {visibleBlocks} from "./TerrainGrid";
import {mapNavigationHandler} from "../game/action/MapNavigationHandler";
import {buildings, rules, weapons, type Action, type Kind, type Weapon} from "../game/strategy/Balance";
import type {Strategy} from "../game/strategy/Strategy";

export type Selection = {source: number; tile: number; action?: Action; invalid?: boolean; level?: number; heads?: number[]};
type Point = {x: number; y: number};
const models = new Map<string, HTMLCanvasElement>();

// One small isometric sprite per building/material combination, generated locally.
export function model(kind: Kind, friendly: boolean) {
	const key = kind + String(friendly);
	const saved = models.get(key);
	if (saved) return saved;
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = 96;
	const c = canvas.getContext("2d");
	if (!c) return canvas;
	c.scale(2, 2);
	const fill = friendly ? "#6ce7db" : "#ff9a78";
	const poly = (color: string, ...p: number[]) => {
		c.beginPath();
		c.moveTo(p[0], p[1]);
		for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
		c.closePath();
		c.fillStyle = color;
		c.fill();
		c.lineWidth = 0.7;
		c.strokeStyle = "#0c2028";
		c.stroke();
	};
	const block = (x: number, y: number, w: number, h: number, roof: string) => {
		poly("#c1b9a4", x - w, y - h, x, y - h + w / 2, x, y + w / 2, x - w, y);
		poly("#4b5961", x, y - h + w / 2, x + w, y - h, x + w, y, x, y + w / 2);
		poly(roof, x - w, y - h, x, y - h - w / 2, x + w, y - h, x, y - h + w / 2);
		c.fillStyle = "#ffe9ae";
		for (let j = 4; j < h; j += 4) c.fillRect(x + 1, y - h + w / 2 + j - 2, w * 0.45, 1.5);
	};
	poly("#102531cb", 2, 32, 24, 19, 46, 32, 24, 46);
	poly("#677876", 3, 30, 24, 19, 45, 30, 24, 41);
	poly(fill, 3, 30, 24, 41, 45, 30, 45, 34, 24, 45, 3, 34);
	if (kind === "city") {
		block(23, 24, 8, 17, "#e3d7c1");
		block(13, 30, 7, 11, "#b45f44");
		block(33, 30, 7, 19, fill);
		block(23, 35, 6, 8, "#b45f44");
	} else if (kind === "factory") {
		block(30, 22, 4, 17, "#d77146");
		block(21, 25, 4, 17, "#d77146");
		block(16, 30, 9, 7, "#846f55");
		block(29, 33, 10, 7, "#d09b63");
	} else if (kind === "port") {
		block(14, 27, 8, 8, "#d5794c");
		block(28, 33, 9, 4, fill);
		poly("#e9ae57", 24, 25, 26, 6, 30, 6, 30, 25);
		poly("#ffcf70", 17, 10, 27, 5, 44, 14, 44, 17, 26, 10, 17, 13);
		c.fillStyle = "#14232d";
		c.fillRect(40, 15, 1, 10);
		c.fillRect(38, 23, 5, 3);
	} else if (kind === "fort") {
		block(24, 30, 15, 9, "#676956");
		for (const [x, y] of [
			[12, 30],
			[24, 35],
			[36, 30],
			[24, 24],
		])
			block(x, y, 4, 12, "#98997d");
	} else {
		block(24, 31, 14, 6, "#7b867c");
		c.translate(24, 26);
		if (kind === "sam") c.rotate(0.65);
		for (const x of kind === "sam" ? [-6, 0, 6] : [0]) {
			const w = kind === "sam" ? 2.6 : 5;
			poly("#e1e6dc", x - w, 1, x - w, -14, x, -21, x + w, -14, x + w, 1);
			poly("#cb5344", x - w, -14, x, -21, x + w, -14);
			c.fillStyle = "#45555b";
			c.fillRect(x, -13, w, 13);
		}
	}
	models.set(key, canvas);
	return canvas;
}

export function drawStrategy(c: CanvasRenderingContext2D, g: Strategy, id: number, selection?: Selection) {
	const map = mapNavigationHandler.globe,
		z = map.zoom,
		w = innerWidth,
		h = innerHeight;
	const ratio = Math.min(devicePixelRatio, 1.5, Math.sqrt(900000 / (w * h)));
	if (c.canvas.width !== Math.round(w * ratio) || c.canvas.height !== Math.round(h * ratio)) {
		c.canvas.width = Math.round(w * ratio);
		c.canvas.height = Math.round(h * ratio);
	}
	c.setTransform(ratio, 0, 0, ratio, 0, 0);
	c.clearRect(0, 0, w, h);
	const pos = (t: number) => map.project(g.x(t) + 0.5, g.y(t) + 0.5);
	const visible = (p: Point | null): p is Point => !!p && p.x >= -40 && p.y >= -40 && p.x <= w + 40 && p.y <= h + 40;
	const line = (points: (Point | null)[], color: string, width: number) => {
		c.beginPath();
		let start = true;
		for (const p of points) {
			if (!p) {
				start = true;
				continue;
			}
			if (start) c.moveTo(p.x, p.y);
			else c.lineTo(p.x, p.y);
			start = false;
		}
		c.lineWidth = width;
		c.strokeStyle = color;
		c.stroke();
	};
	const ring = (tile: number, r: number, color: string, fill = false) => {
		const points = [];
		for (let i = 0; i <= 80; i++) {
			const a = (i * Math.PI) / 40;
			points.push(map.project(g.x(tile) + 0.5 + Math.cos(a) * r, g.y(tile) + 0.5 + Math.sin(a) * r));
		}
		line(points, color, 1.6);
		if (fill && !points.includes(null)) {
			c.fillStyle = color + "26";
			c.fill();
		}
	};
	if (z > 0.9 && g.fallout.size) {
		c.fillStyle = "#a9bc37a6";
		visibleBlocks(map, 32, 0, 0, w, h, (left, top) => {
			const tiles = g.falloutBlocks.get(left + top * g.width);
			if (!tiles) return;
			for (const t of tiles) {
				const p = pos(t);
				if (!visible(p)) continue;
				const size = Math.max(1, z * 0.84);
				c.fillRect(p.x - size / 2, p.y - size / 2, size, size);
			}
		});
	}
	if (z >= 1.5) {
		for (const l of g.rails) {
			const a = pos(l.from.tile),
				b = pos(l.to.tile);
			// A short rail cannot reach the viewport if even its closest possible
			// endpoint projection is more than one route length outside the view.
			const bound = z * l.path.length + map.reliefScale * .09 + 48;
			if (a && (a.x < -bound || a.y < -bound || a.x > w + bound || a.y > h + bound)) continue;
			const points = l.path.map(pos);
			if (!visible(a) && !visible(b) && !points.some(visible)) continue;
			line(points, "#302923", 3.4);
			c.setLineDash([2, 4]);
			line(points, "#d4c7a7", 2);
			c.setLineDash([]);
		}
		for (const s of visibleSites(g, map)) {
			const p = pos(s.tile);
			if (!visible(p)) continue;
			const size = Math.min(48, 9 + z * 2.8);
			c.globalAlpha = s.level ? 1 : 0.62;
			if (z < 4) c.drawImage(model(s.kind, s.owner === id), p.x - size / 2, p.y - size * 0.72, size, size);
			c.globalAlpha = 1;
			if (s.finish) {
				const t = 1 - (s.finish - g.now) / buildings[s.kind].time;
				c.fillStyle = "#112a37";
				c.fillRect(p.x - size / 2, p.y + size * 0.3 + Math.min(85,z*1.3), size, 5);
				c.fillStyle = "#ffcd65";
				c.fillRect(p.x - size / 2, p.y + size * 0.3 + Math.min(85,z*1.3), size * t, 4);
			} else if (z > 4) {
				c.font = "bold 12px sans-serif";
				c.lineWidth = 3;
				c.strokeStyle = "#142634";
				c.fillStyle = "white";
				c.strokeText(String(s.level), p.x + size * 0.26 + Math.min(100,z*1.7), p.y + Math.min(72,z+7));
				c.fillText(String(s.level), p.x + size * 0.26 + Math.min(100,z*1.7), p.y + Math.min(72,z+7));
			}
		}
		for (const batch of [g.trades, g.fleet, g.trains]) for (const d of batch) {
			if (z >= 4 && ("hp" in d || d.from.kind !== "factory")) {
				const {x,y} = g.sailing(d);
				const p = map.project(x,y,true);
				if (!visible(p)) continue;
				const yBar = p.y + Math.min(95,14+z*1.6);
				c.fillStyle = "#102434";
				c.fillRect(p.x-19,yBar-1,38,6);
				c.fillStyle = d.owner === id ? "#69efc4" : "#fa7853";
				c.fillRect(p.x-18,yBar,36*("hp" in d ? d.hp/rules.health : 1),4);
				continue;
			}
			const tile = g.position(d),
				p = pos(tile);
			if (!visible(p)) continue;
			const next = pos(g.position(d, 1));
			c.save();
			c.translate(p.x, p.y);
			if (next) c.rotate(Math.atan2(next.y - p.y, next.x - p.x));
			const scale = Math.min(1.55, 0.48 + z * 0.08);
			c.scale(scale, scale);
			c.strokeStyle = "#122633";
			c.lineWidth = 1.5;
			if ("from" in d && d.from.kind === "factory") {
				for (const x of [-13, -4, 5]) {
					c.fillStyle = x === 5 ? "#b34a2a" : "#e4af55";
					c.fillRect(x, -3, 8, 6);
					c.strokeRect(x, -3, 8, 6);
				}
			} else {
				c.fillStyle = "hp" in d ? "#8796a3" : d.loot ? "#ffd15a" : "#e6dfca";
				c.beginPath();
				c.moveTo(-13, -4);
				c.lineTo(6, -5);
				c.lineTo(15, 0);
				c.lineTo(6, 5);
				c.lineTo(-13, 4);
				c.closePath();
				c.fill();
				c.stroke();
				c.fillStyle = d.owner === id ? "#35e6d2" : "#d15a43";
				c.fillRect(-9, -3, 9, 6);
				c.fillStyle = "#273c4b";
				c.fillRect(1, -2, "hp" in d ? 11 : 5, 4);
				if ("hp" in d) {
					c.fillStyle = "#132333";
					c.fillRect(-10, -10, 20, 3);
					c.fillStyle = "#75de91";
					c.fillRect(-10, -10, (d.hp / rules.health) * 20, 3);
				}
			}
			c.restore();
		}
	}
	for (const [boat,contact] of g.contacts) {
		if (boat.getPlayer().id !== id && contact.gun.owner !== id) continue;
		const p = map.project(boat.getX(),boat.getY(),true);
		c.setLineDash([5,6]);
		line([pos(contact.gun.tile),p],"#ffad72",1.6);
		c.setLineDash([]);
		if (!visible(p)) continue;
		const y = p.y+Math.min(95,16+z*1.6);
		c.fillStyle="#1e1e26";
		c.fillRect(p.x-24,y,48,7);
		c.fillStyle=boat.hp > rules.transportDamage ? "#ffc653" : "#ff503e";
		c.fillRect(p.x-23,y+1,46*boat.hp/rules.transportHealth,5);
	}
	for(const shot of g.shots) {
		const a=pos(shot.from), b=pos(shot.to);
		if(!a || !b) continue;
		const t=(g.now-shot.start)/rules.tps;
		if(t<.35) line([a,b],"rgba(255,204,116,"+(1-t/.35)+")",2.5);
		if(!visible(b)) continue;
		const radius=(shot.sunk ? 42 : 17)*(.22+t);
		const flash=c.createRadialGradient(b.x,b.y,0,b.x,b.y,radius);
		flash.addColorStop(0,"#fff6d7");
		flash.addColorStop(.4,shot.sunk ? "#ff6623" : "#ffe296");
		flash.addColorStop(1,"#ff5a0000");
		c.globalAlpha=1-t;
		c.fillStyle=flash;
		c.fillRect(b.x-radius,b.y-radius,2*radius,2*radius);
		c.globalAlpha=1;
	}
	for (const batch of [g.missiles, g.interceptors]) for (const m of batch) {
		const p = pos(g.flight(m));
		if (!p) continue;
		const color = "targets" in m ? "#54ecff" : "#ff623f";
		line([pos(g.flight(m, Math.max(m.start, g.now - 10))), p], color, 2);
		c.fillStyle = "#fff6c9";
		c.beginPath();
		c.arc(p.x, p.y, 3, 0, Math.PI * 2);
		c.fill();
	}
	for (const b of g.blasts) if (visible(pos(b.tile)) || b.radius * z > 25) ring(b.tile, b.radius, "#ffae51", true);
	const mark=g.diplomacy.marks.get(id);
	if(mark)ring(mark.tile,Math.max(2,14/z),"#ffdb63");
	for(const [owner,pockets] of g.supply.pockets){
		if(!mapDetails.supply&&owner!==id)continue;
		for(const p of pockets){
			const point=pos(p.tile);
			const end=p.arrival|| (g.now<p.since+600?p.since+600:p.deadline);
			const color=p.arrival?"#80eacd":"#ffc052";
			if(mapDetails.supply){
				line(p.route.length?p.route.map(pos):[point,pos(p.cut)],color,2);
				if(!p.arrival)ring(p.cut,Math.max(1,10/z),"#ff7858");
			}
			if(!visible(point))continue;
			const text=p.state+(end>g.now?" · "+Math.ceil((end-g.now)/20)+tr(" sn"):"")+(g.supply.isWeak(p.tile)?tr(" · Zayıf"):"");
			c.font="bold 12px sans-serif";c.lineWidth=4;c.strokeStyle="#122a38";c.fillStyle=color;
			const x=Math.max(4,Math.min(w-c.measureText(text).width-4,point.x));
			c.strokeText(text,x,point.y);c.fillText(text,x,point.y);
		}
	}
	if (!selection) return;
	const {tile, action, source} = selection;
	if (tile < 0) {
		const f = action === "move" && g.fleet.find((v) => v.id === source);
		if (f) ring(f.center, rules.patrol, "#66edf4");
		return;
	}
	if (action === "recall") return;
	const color = selection.invalid ? "#ff846b" : "#65ffdf";
	const kind = action && action in buildings ? action : g.sites.get(source)?.kind;
	if (action && action in weapons) {
		const bomb = weapons[action as Weapon];
		line([pos(source), pos(tile)], "#ffb65f", 1.5);
		ring(tile, bomb.outer, "#ffb45b", true);
		ring(tile, bomb.inner, "#ff584c", true);
		if (selection.heads) for (const t of selection.heads) {
			const p = pos(t), margin = bomb.outer*z + 48;
			if (t !== tile && p && p.x >= -margin && p.y >= -margin && p.x < w + margin && p.y < h + margin)
				ring(t, bomb.outer, "#ff665e");
		}
	} else if (action === "move" || action === "ship") {
		ring(tile, rules.patrol, color, true);
		ring(tile, rules.radar, "#ffd777");
	} else {
		if (kind === "fort") ring(tile, rules.fortRadius, color, true);
		if (kind === "factory") ring(tile, rules.railRange, color, true);
		if (kind === "sam") {
			ring(tile, rules.intercept, color, true);
			ring(tile, rules.track, "#ffcf72");
		}
		if (action && action in buildings) ring(tile, rules.spacing, color);
	}
	const p = pos(tile);
	if (p) {
		c.strokeStyle = color;
		c.lineWidth = 2.5;
		c.beginPath();
		c.arc(p.x, p.y, 15, 0, Math.PI * 2);
		c.stroke();
	}
}
