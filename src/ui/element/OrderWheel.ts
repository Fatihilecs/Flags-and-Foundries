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
type Block = {left: number; right: number; top: number; bottom: number};
type WheelBounds = Block & {blocks: Block[]};

/** Prefer an exposed border and unobstructed controls. Shrink the ring only
 * when neither side of the selected tile fits beside the active tools. */
export function wheelLayout(x: number, y: number, width: number, height: number, bounds?: WheelBounds) {
	const {top, bottom, left, right, blocks} = bounds ?? {
		top: 48,
		bottom: height - 68,
		left: 8,
		right: width - 8,
		blocks: [],
	};
	const max = Math.min(width < 440 ? 288 : 300, right - left, bottom - top);

	const clamp = (n: number, min: number, limit: number) => Math.min(limit, Math.max(min, n));
	let best = {l: left, t: top, size: max},
		cost = Infinity;
	for (const size of [max, Math.min(max, 254), Math.min(max, 215), Math.min(max, 192)]) {
		const r = size / 2;
		const wide = right - left > size * 2;
		const beside = [
			[x + 12, y - r],
			[x - size - 12, y - r],
		];
		const vertical = [
			[x - r, y + 12],
			[x - r, y - size - 12],
		];
		const options = wide ? [...beside, ...vertical] : [...vertical, ...beside];
		options.push([left + 52, top], [right - size, top], [right - size, bottom - size], [left, bottom - size]);
		for (const [i, [a, b]] of options.entries()) {
			const l = clamp(a, left, right - size),
				t = clamp(b, top, bottom - size);
			const cx = l + r,
				cy = t + r;
			let penalty = (max - size) * 1.1 + i * 0.7 + Math.abs(a - l) * 0.1 + Math.abs(b - t) * 0.1;
			if (Math.hypot(cx - x, cy - y) < r + 8) penalty += 350;
			for (const rect of blocks) {
				const distance = Math.hypot(cx - clamp(cx, rect.left, rect.right), cy - clamp(cy, rect.top, rect.bottom));
				if (distance < r + 3) penalty += 500 + (r + 3 - distance);
			}
			if (penalty < cost) {
				best = {l, t, size};
				cost = penalty;
			}
		}
	}
	return {left: best.l, top: best.t, size: best.size};
}

export function wheelPosition(index: number, count: number) {
	const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
	return {x: 50 + 33.5 * Math.cos(angle), y: 50 + 33.5 * Math.sin(angle)};
}
