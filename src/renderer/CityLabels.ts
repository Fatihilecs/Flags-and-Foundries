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
import {canvasContext} from "./Canvas2D";
import type {GlobeProjection} from "../game/action/GlobeProjection";
import {gameQuitRegistry} from "../game/Game";
import {mapDetails, placeName} from "./MapDetails";

const width = 320,
	height = 44;
const columns = 4,
	rows = 28;
const limit = columns * rows;
export type LabelBox = [left: number, top: number, right: number, bottom: number];
type Label = {slot: number; width: number; used: number};

/** Cache high-DPI type and marker artwork in a small sheet. Only newly visible
 * names need rasterization. Player names and troop counts take priority. */
export class CityLabels {
	private readonly layer = canvasContext(document.getElementById("cityLabels") as HTMLCanvasElement);
	private readonly sheet = document.createElement("canvas");
	private readonly tool = canvasContext(this.sheet);
	private readonly labels = new Map<string, Label>();
	private frame = 0;
	private camera = "";
	private places: typeof mapDetails.cities;
	private light = false;

	constructor() {
		this.sheet.width = width * columns;
		this.sheet.height = height * rows;
		gameQuitRegistry.register(() => this.hide());
		void document.fonts.ready.then(() => {
			this.labels.clear();
			this.camera = "";
		});
	}

	private hide() {
		if (this.layer.canvas.width !== 1) this.layer.canvas.width = this.layer.canvas.height = 1;
		this.camera = "";
		this.places = null;
	}

	private label(name: string, capital: number, priority: number) {
		const key = `${capital}/${priority}/${name}`;
		const cached = this.labels.get(key);
		if (cached) {
			cached.used = this.frame;
			return cached;
		}
		let slot = this.labels.size;
		if (slot === limit) {
			let oldest = this.frame,
				drop = "";
			for (const [k, v] of this.labels) {
				if (v.used < oldest) {
					oldest = v.used;
					slot = v.slot;
					drop = k;
				}
			}
			if (!drop) return null;
			this.labels.delete(drop);
		}

		const c = this.tool;
		c.setTransform(1, 0, 0, 1, (slot % columns) * width, Math.floor(slot / columns) * height);
		c.clearRect(0, 0, width, height);
		c.fillStyle = this.light ? "#18272c" : capital ? "#ffdc8d" : "#f8f4e6";
		c.strokeStyle = this.light ? "#f9efd9" : "#151b20";
		c.lineWidth = 3;
		c.lineJoin = "round";
		c.beginPath();
		if (capital) {
			for (let j = 0; j < 10; j++) {
				const radius = j % 2 ? 5.5 : 11;
				c.lineTo(14 + Math.sin((j * Math.PI) / 5) * radius, 22 - Math.cos((j * Math.PI) / 5) * radius);
			}
			c.closePath();
		} else c.arc(14, 22, priority >= 3 ? 6 : 4, 0, Math.PI * 2);
		c.stroke();
		c.fill();
		c.font = `600 ${capital ? 27 : priority >= 3 ? 25 : 23}px Barlow, Arial, sans-serif`;
		c.lineWidth = this.light ? 3.2 : 4;
		c.strokeStyle = this.light ? "rgba(255,248,222,.9)" : "rgba(18,22,26,.9)";
		c.textBaseline = "middle";
		c.strokeText(name, 30, 23, width - 36);
		c.fillText(name, 30, 23, width - 36);

		const entry = {slot, width: Math.min(width, Math.ceil(c.measureText(name).width) + 36), used: this.frame};
		this.labels.set(key, entry);
		return entry;
	}

	draw(map: GlobeProjection, boxes: LabelBox[]) {
		if (!mapDetails.labels || map.zoom < 1.6 || !mapDetails.cities) {
			if (this.layer.canvas.width !== 1) this.hide();
			return;
		}
		const w = innerWidth,
			h = innerHeight;
		const light = mapDetails.print && !mapDetails.night;
		if (this.light !== light) {
			this.labels.clear();
			this.light = light;
			this.camera = "";
		}
		// Keep text sharp when the 3D surface switches to a lower resolution.
		// Stationary cameras do not upload textures or redraw the overlay.
		const key = [
			w,
			h,
			devicePixelRatio,
			map.longitude,
			map.latitude,
			map.pitch,
			map.radius,
			mapDetails.countryRevision,
			mapDetails.hudRevision,
			...boxes,
		].join("/");
		if (this.places === mapDetails.cities && this.camera === key) return;
		this.places = mapDetails.cities;
		this.camera = key;
		this.frame++;
		const c = this.layer;
		const scale = Math.min(devicePixelRatio, 2, Math.sqrt(1800000 / (w * h)));
		const targets = Math.round(w * scale),
			lines = Math.round(h * scale);
		if (c.canvas.width !== targets || c.canvas.height !== lines) {
			c.canvas.width = targets;
			c.canvas.height = lines;
			c.setTransform(scale, 0, 0, scale, 0, 0);
		} else c.clearRect(0, 0, w, h);
		let drawn = 0;
		for (const [x, y, rank, source, capital] of mapDetails.cities.visible(map)) {
			if (drawn === limit) break;
			const p = map.project(x, y, true);
			if (!p || p.depth < 0.42 || p.x < 4 || p.y < -28 || p.x > 2 * map.centerX || p.y > 2 * map.centerY + 60)
				continue;
			const point = map.project(x, y);
			if (!point) continue;
			const name = placeName(source);
			const left = Math.round(point.x) - 7,
				top = Math.round(point.y) - 11;
			const right = left + Math.min(160, 20 + name.length * (capital ? 8 : 7));
			if (left < 0 || top < 0 || right > w || top + 22 > h) continue;
			if (mapDetails.countryBoxes.some((b) => right > b[0] && left < b[2] && top + 22 > b[1] && top < b[3]))
				continue;
			if (boxes.some((b) => right + 9 > b[0] && left - 9 < b[2] && top + 25 > b[1] && top - 3 < b[3])) continue;
			const label = this.label(name, capital, rank);
			if (!label) break;
			boxes.push([left, top, left + label.width / 2, top + 22]);

			c.drawImage(
				this.sheet,
				(label.slot % columns) * width,
				Math.floor(label.slot / columns) * height,
				label.width,
				height,
				left,
				top,
				label.width / 2,
				height / 2,
			);
			drawn++;
		}
	}
}
