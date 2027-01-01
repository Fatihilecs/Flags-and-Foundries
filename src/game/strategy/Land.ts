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
export type Point = {x: number; y: number};
export type Spine = {span: number; anchor: Point; size: number};
export function neighbors(t: number, w: number, length: number, wrap: boolean, visit: (n: number) => void) {
	const x = t % w;
	if (x) visit(t - 1);
	else if (wrap) visit(t + w - 1);
	if (x < w - 1) visit(t + 1);
	else if (wrap) visit(t - w + 1);
	if (t >= w) visit(t - w);
	if (t + w < length) visit(t + w);
}

// Every connected component has a border seed. Scratch arrays are reused
// within a match, so there is no global land scan after initialization.
export class Land {
	private seen: Uint8Array;

	constructor(
		readonly owners: Uint16Array,
		readonly width: number,
		readonly wrap: boolean,
	) {}
	parts(id: number, border: Set<number>) {
		this.seen ??= new Uint8Array(this.owners.length);
		const parts: number[][] = [];
		for (const t of border) {
			if (this.seen[t] || this.owners[t] !== id) continue;
			const cells = [t];
			this.seen[t] = 1;
			const add = (n: number) => {
				if (!this.seen[n] && this.owners[n] === id) {
					this.seen[n] = 1;
					cells.push(n);
				}
			};
			for (let i = 0; i < cells.length; i++) neighbors(cells[i], this.width, this.owners.length, this.wrap, add);
			parts.push(cells);
		}
		for (const part of parts) for (const t of part) this.seen[t] = 0;
		return parts.sort((a, b) => b.length - a.length || a[0] - b[0]);
	}
	// Expand horizontal runs, keeping coordinates continuous at the date line.
	// Only the largest landmass contributes to the label and camera target.
	spine(id: number, border: Set<number>): Spine | undefined {
		const w = this.width,
			owners = this.owners,
			seen = (this.seen ??= new Uint8Array(owners.length));
		type Run = {left: number; right: number; y: number};
		const runs: Run[] = [];
		let best = 0,
			begin = 0,
			end = 0,
			cx = 0,
			cy = 0;
		const col = (x: number) => (this.wrap ? ((x % w) + w) % w : x);
		const free = (x: number, row: number) => {
			if (!this.wrap && (x < 0 || x >= w)) return false;
			const t = row + col(x);
			return !seen[t] && owners[t] === id;
		};
		const expand = (x: number, y: number) => {
			const row = y * w;
			let left = x,
				right = x;
			seen[row + col(x)] = 1;
			while (free(left - 1, row)) seen[row + col(--left)] = 1;
			while (free(right + 1, row)) seen[row + col(++right)] = 1;
			runs.push({left, right, y});
			return right;
		};
		for (const seed of border) {
			if (seen[seed] || owners[seed] !== id) continue;
			const start = runs.length;
			expand(seed % w, Math.floor(seed / w));
			let count = 0,
				sx = 0,
				sy = 0;
			for (let i = start; i < runs.length; i++) {
				const {left, right, y} = runs[i],
					length = right - left + 1;
				count += length;
				sx += (left + right) * 0.5 * length;
				sy += y * length;
				for (let ny = y - 1; ny <= y + 1; ny += 2) {
					const row = ny * w;
					if (row < 0 || row >= owners.length) continue;
					for (let x = left; x <= right; x++) if (free(x, row)) x = expand(x, ny);
				}
			}
			if (count > best) {
				best = count;
				begin = start;
				end = runs.length;
				cx = sx / count;
				cy = sy / count;
			}
		}
		let score = Infinity,
			ax = 0,
			ay = 0,
			span = 1;
		const radius = Math.sqrt(best);
		for (let i = 0; i < runs.length; i++) {
			const {left, right, y} = runs[i],
				row = y * w;
			const a = col(left),
				b = col(right);
			if (a > b) {
				seen.fill(0, row + a, row + w);
				seen.fill(0, row, row + b + 1);
			} else seen.fill(0, row + a, row + b + 1);
			if (i < begin || i >= end) continue;
			const x = Math.round(Math.max(left, Math.min(right, cx * 0.45 + (left + right) * 0.275)));
			const width = 2 * Math.min(x - left, right - x) + 1;
			// Prefer rows clear of lakes and coastlines, even near the centroid.
			let clear = 0;
			for (let step = 1; step <= radius * 0.24; step += Math.max(1, Math.floor(radius / 16))) {
				const t = row + col(x);
				if (owners[t - step * w] !== id || owners[t + step * w] !== id) break;
				clear = step;
			}
			const cost = (x - cx) ** 2 + (y - cy) ** 2 - 0.07 * radius * Math.min(width, radius) - 0.18 * radius * clear;
			if (cost < score) {
				score = cost;
				ax = col(x);
				ay = y;
				span = width;
			}
		}
		if (!best) return;
		// Distance to the nearest border bounds the legacy badge on narrow land.
		let distance = Infinity;
		for (const t of border) {
			if (owners[t] !== id) continue;
			let dx = Math.abs((t % w) - ax);
			if (this.wrap) dx = Math.min(dx, w - dx);
			distance = Math.min(distance, dx * dx + (Math.floor(t / w) - ay) ** 2);
		}
		return {
			anchor: {x: ax + 0.5, y: ay + 0.5},
			size: Math.max(Math.sqrt(distance) * 2 + 1, Math.min(span * 0.72, radius * 0.64)),
			span,
		};
	}
}
