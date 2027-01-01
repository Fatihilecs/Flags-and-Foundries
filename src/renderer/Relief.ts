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
import type {GlobeProjection} from "../game/action/GlobeProjection";
import type {GameMap} from "../map/GameMap";

/** Periodic value noise in two bands. Independent of the simulation RNG. */
export function weatherNoise(size = 512): Uint8Array {
	const field = new Float32Array(size * size);
	const detail = new Float32Array(size * size);
	let seed = 7829;
	for (let cells = 4; cells <= size; cells *= 2) {
		const values = new Float32Array(cells * cells);
		for (let i = 0; i < values.length; i++) {
			seed = Math.imul(1664525, seed) + 1013904223 | 0;
			values[i] = seed / 2147483648;
		}
		const weight = (4 / cells) ** 0.68;
		for (let y = 0; y < size; y++) {
			const py = y * cells / size, row = Math.floor(py);
			const top = row * cells, bottom = (row + 1) % cells * cells;
			let fy = py - row;
			fy *= fy * (3 - 2 * fy);
			for (let x = 0; x < size; x++) {
				const px = x * cells / size, left = Math.floor(px), right = (left + 1) % cells;
				let fx = px - left;
				fx *= fx * (3 - 2 * fx);
				const a = values[top + left] * (1 - fx) + values[top + right] * fx;
				const b = values[bottom + left] * (1 - fx) + values[bottom + right] * fx;
				const sample = (a * (1 - fy) + b * fy) * weight;
				field[x + size * y] += sample;
				if (cells >= 32) detail[x + size * y] += sample;
			}
		}
	}
	const data = new Uint8ClampedArray(field.length * 2);
	for (let i = 0; i < field.length; i++) {
		data[2 * i] = 128 + field[i] * 74;
		data[2 * i + 1] = 128 + detail[i] * 290;
	}
	return new Uint8Array(data.buffer);
}

type Geography = Pick<GameMap, "width" | "height" | "tiles" | "tileTypes">;

/** A regular grid on the sphere. Preserve the source mountain belts and blend
 * the coarse elevation classes before adding finer rock ridges. */
export class Relief {
	readonly columns: number;
	readonly rows: number;
	readonly vertices: Float32Array;
	readonly indices: Uint32Array;
	readonly slopes: Float32Array;
	private readonly patches: {u: number, v: number, start: number, end: number}[] = [];
	private readonly block = 32;

	constructor(private readonly map: Geography, noise: Uint8Array, strideCells = 4) {
		const {width, height, tiles} = map;
		const nx = this.columns = Math.ceil(width / strideCells), ny = this.rows = Math.ceil(height / strideCells);
		const stride = nx + 1;
		const count = stride * (ny + 1);
		const field = new Float32Array(count);
		const heights = map.tileTypes.map(t => t.navigable ? 0 : t.colorBase === "mountain" ? (t.colorVariant < 8 ? 1 : 0.60) : t.colorVariant > 7 ? 0.22 : 0.085);
		const data = this.vertices = new Float32Array(count * 4);
		const sample = (x: number, y: number) => heights[tiles[Math.min(width - 1, Math.max(0, x)) + width * Math.min(height - 1, Math.max(0, y))]];
		for (let j = 0; j <= ny; j++) {
			for (let i = 0; i <= nx; i++) {
				const x = Math.round(i * width / nx), y = Math.round(j * height / ny);
				const k = i + j * stride;
				field[k] = (sample(x-2,y-2) + sample(x+1,y-2) + sample(x-2,y+1) + sample(x+1,y+1)) * 0.25;
			}
		}
		const elevation = (i: number, j: number) => field[i + stride * j];
		for (let j = 1; j < ny; j++) {
			for (let i = 1; i < nx; i++) {
				const k = i + j * stride;
				const h = elevation(i,j);
				if (!h) continue;
				const avg = (field[k-1] + field[k+1] + field[k-stride] + field[k+stride]) / 4;
				const relief = 0.5 * (h + avg);
				const n = 2 * ((i * 5 & 511) + (j * 5 & 511) * 512);
				const ridge = Math.max(0, 1 - Math.abs(noise[n+1] / 128 - 1));
				data[k * 4] = (width === height ? 0.016 : 0.024) * relief * (0.16 + ridge * ridge * 0.78 + noise[n] / 750);
			}
		}
		const indices = this.indices = new Uint32Array(nx * ny * 6);
		this.slopes = new Float32Array(count * 2);
		for (let j = 0; j <= ny; j++) {
			for (let i = 0; i <= nx; i++) {
				const k = i + stride * j, v = 4 * k;
				data[v+1] = i / nx;
				data[v+2] = j / ny;
				data[v+3] = field[k];
				if (i === 0 || i === nx || j === 0 || j === ny) continue;
				this.slopes[k*2] = (data[v+4] - data[v-4]) * nx / 2;
				this.slopes[k*2+1] = (data[v+4*stride] - data[v-4*stride]) * ny / 2;
			}
		}

		// Keep each patch contiguous so visible runs need only one draw call.
		let cursor = 0;
		for (let y = 0; y < ny; y += this.block) {
			for (let x = 0; x < nx; x += this.block) {
				const xEnd = Math.min(x+this.block,nx), yEnd = Math.min(y+this.block,ny);
				const start = cursor;
				for (let j = y; j < yEnd; j++) {
					for (let i = x; i < xEnd; i++) {
						const k = i + stride * j;
						const flip = (i+j)%2;
						indices[cursor++] = k;
						indices[cursor++] = k + stride;
						indices[cursor++] = k + 1 + flip*stride;
						indices[cursor++] = k + 1 - flip;
						indices[cursor++] = k + stride + flip;
						indices[cursor++] = k + stride + 1 - flip*stride;
					}
				}
				this.patches.push({u:(x+xEnd)/(2*nx)-.5, v:(y+yEnd)/(2*ny)-.5, start, end:cursor});
			}
		}
	}

	visible(map: GlobeProjection, x: number, y: number, width: number, height: number, draw: (first: number,count: number) => void) {
		const c = Math.cos(map.viewLatitude), s = Math.sin(map.viewLatitude);
		// Upper bound on spherical arc to any vertex, including peak displacement.
		const bound = .5*this.block*Math.hypot(map.spanX/this.columns,map.spanY/this.rows);
		const margin = map.radius*bound + .055*map.reliefScale + 1;
		let start = -1, end = 0;
		for (const patch of this.patches) {
			const lon = patch.u*map.spanX - map.longitude, lat = patch.v*map.spanY;
			const vx = Math.sin(lon)*Math.cos(lat), vy = Math.sin(lat), vz = Math.cos(lon)*Math.cos(lat);
			if (vy*s + vz*c < -bound || Math.abs(vx*map.radius - x) > width/2 + margin ||
				Math.abs((vy*c - vz*s + map.tilt)*map.radius - y) > height/2 + margin) continue;
			if (end !== patch.start || start < 0) {
				if (start >= 0) draw(start,end-start);
				start = patch.start;
			}
			end = patch.end;
		}
		if (start >= 0) draw(start,end-start);
	}

	heightAt(x: number, y: number) {
		const u = x / this.map.width * this.columns, v = y / this.map.height * this.rows;
		const i = Math.min(this.columns - 1, Math.floor(u)), j = Math.min(this.rows - 1, Math.floor(v));
		const dx = u-i, dy = v-j, stride = this.columns + 1;
		const k = 4 * (i + j * stride), h = this.vertices;
		if ((i+j)%2) {
			if (dx < dy) return h[k]*(1-dy) + h[k+4*stride]*(dy-dx) + h[k+4*(stride+1)]*dx;
			return h[k]*(1-dx) + h[k+4]*(dx-dy) + h[k+4*(stride+1)]*dy;
		}
		if (dx + dy <= 1) return h[k] * (1-dx-dy) + h[k+4] * dx + h[k+4*stride] * dy;
		return h[k+4*(stride+1)] * (dx+dy-1) + h[k+4] * (1-dy) + h[k+4*stride] * (1-dx);
	}
}
