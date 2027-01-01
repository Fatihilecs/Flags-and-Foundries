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
type Vertex = [number, number, number];

/** Hull coordinates: bow along +X, starboard along +Y and up along +Z.
 * Material indices are shared with ShipShader.frag. */
export function buildShip(merchant: boolean, transport = false, distant = false) {
	const out: number[] = [];
	function tri(a: Vertex, b: Vertex, c: Vertex, material: number) {
		for (const v of [a, b, c]) out.push(...v, material);
	}
	function quad(a: Vertex, b: Vertex, c: Vertex, d: Vertex, material: number) {
		tri(a, b, c, material);
		tri(a, c, d, material);
	}
	function box(x: number, y: number, z: number, length: number, width: number, height: number, material: number) {
		const l = length / 2,
			w = width / 2;
		const corners = (h: number): Vertex[] => [
			[x - l, y - w, h],
			[x + l, y - w, h],
			[x + l, y + w, h],
			[x - l, y + w, h],
		];
		const top = corners(z + height),
			base = corners(z);
		quad(top[0], top[1], top[2], top[3], material);
		for (let i = 0; i < 4; i++) quad(base[i], base[(i + 1) % 4], top[(i + 1) % 4], top[i], material);
	}

	function taper(x: number, z: number, l: number, w: number, h: number, ratio: number, m: number) {
		const ring = (i: number, s: number, v: number): Vertex => [
			x + l * s * Math.cos((i * Math.PI) / 6),
			w * s * Math.sin((i * Math.PI) / 6),
			v,
		];
		for (let i = 0; i < 12; i++) {
			const a = ring(i, ratio, z + h),
				b = ring(i + 1, ratio, z + h);
			quad(ring(i, 1, z), ring(i + 1, 1, z), b, a, m);
			tri(a, b, [x, 0, z + h], m);
		}
	}

	// Translucent surfaces are drawn back to front before the opaque hull.
	quad([-13, -1.2, -0.09], [-4, -0.64, -0.09], [-4, 0.64, -0.09], [-13, 1.2, -0.09], 10);
	for (const side of [-1, 1]) {
		tri([4.6, 0, -0.07], [-9, 3.1 * side, -0.07], [-8, 2.5 * side, -0.07], 11);
		tri([1, side, -0.06], [-6, 1.48 * side, -0.06], [-4, 0.48 * side, -0.06], 11);
	}
	quad([-4.6, -0.82, -0.05], [3.2, -0.92, -0.05], [3.2, 1.43, -0.05], [-4.6, 1.26, -0.05], 12);

	const outline = [
		[-4.8, -0.76],
		[-4, -1],
		[2.6, -1],
		[4, -0.65],
		[5.1, 0],
		[4, 0.65],
		[2.6, 1],
		[-4, 1],
		[-4.8, 0.76],
	];
	for (let i = 0; i < outline.length; i++) {
		const [x, y] = outline[i],
			[u, v] = outline[(i + 1) % outline.length];
		const deck = (x: number) => 0.62 + Math.max(x - 2.5, 0) * 0.096;
		const a: Vertex = [x, y, deck(x)],
			b: Vertex = [u, v, deck(u)];
		if (distant) {
			quad([x,y,0],[u,v,0],b,a,8);
			tri(a,b,[0,0,0.62],1);
			continue;
		}
		quad(
			[x * 0.91, y * 0.78, 0],
			[u * 0.91, v * 0.78, 0],
			[u * 0.94, v * 0.85, 0.17],
			[x * 0.94, y * 0.85, 0.17],
			4,
		);
		quad([x * 0.94, y * 0.85, 0.17], [u * 0.94, v * 0.85, 0.17], [u, v, deck(u) - 0.12], [x, y, deck(x) - 0.12], 8);
		quad([x, y, deck(x) - 0.12], [u, v, deck(u) - 0.12], b, a, 0);
		tri(a, b, [0, 0, 0.62], 1);
	}
	const bridge = merchant || transport ? -3 : 0.36;
	if (distant) {
		// Preserve silhouette, flag colour and deck type below ~32 pixels.
		box(bridge,0,.62,1.7,1.45,1.55,2);
		box(bridge,0,2.17,.58,.38,.73,3);
		if (transport) box(.68,0,.62,5.34,1.65,.7,7);
		else if (merchant) {
			for (let i=0;i<3;i++) box(-1+i*1.9,0,.62,1.78,1.6,.8,4+i);
		} else {
			box(-2.2,0,.62,1.5,1.4,1.1,1);
			box(2.8,0,.62,1.45,1.2,.75,1);
		}
		return new Float32Array(out);
	}
	if (merchant || transport) box(bridge, 0, 0.62, 1.7, 1.45, 0.8, 2);
	else {
		taper(bridge, 0.62, 1.38, 0.87, 0.8, 0.69, 1);
		taper(bridge, 1.34, 1.03, 0.82, 0.13, 1.08, 8);
	}
	box(bridge, 0, 1.42, 1.46, 1.6, 0.31, 0);
	box(bridge, 0, 1.73, 1.56, 1.68, 0.13, 2);
	box(bridge - 0.32, 0, 1.86, 0.14, 0.14, 1.23, 0);
	box(bridge - 0.32, 0, 2.66, 0.09, 1.04, 0.1, 2);
	box(bridge - 0.68, 0, 2.81, 0.68, 0.09, 0.36, 3);
	box(bridge - 1.15, 0, 0.62, 0.52, 0.74, 1.5, 8);
	box(bridge - 1.15, 0, 2.12, 0.52, 0.74, 0.18, 0);
	if (transport) {
		box(0.68, 0, 0.62, 5.34, 1.65, 0.33, 1);
		for (const side of [-1, 1]) {
			box(0.7, side * 0.82, 0.95, 5.31, 0.1, 0.41, 2);
			for (const x of [-1.21, 0.13, 1.47]) box(x, side * 0.37, 0.95, 1.17, 0.67, 0.63, 7);
		}
		box(3.37, 0, 0.88, 0.22, 1.44, 0.89, 3);
	} else if (merchant) {
		for (let i = 0; i < 5; i++)
			for (const side of [-1, 1]) {
				box(-1.52 + i * 1.16, side * 0.415, 0.62, 1.08, 0.76, 0.67 + (i % 2) * 0.25, 4 + ((i + (side + 1)) % 3));
			}
	} else {
		taper(-2.1, 0.62, 1, 0.78, 0.62, 0.8, 1);
		taper(-2.3, 1.24, 0.39, 0.39, 0.24, 0.95, 8);
		taper(-2.3, 1.48, 0.34, 0.34, 0.25, 0.74, 2);
		taper(-2.3, 1.73, 0.25, 0.25, 0.12, 0.15, 2);
		// Aft helicopter pad and raised, superfiring forward battery.
		taper(-3.86, 0.62, 0.73, 0.73, 0.05, 1, 0);
		for (const y of [-0.22, 0.22]) box(-3.86, y, 0.67, 0.66, 0.08, 0.03, 2);
		box(-3.86, 0, 0.67, 0.09, 0.46, 0.03, 2);
		for (const x of [2.13, 3.39]) {
			const z = x < 3 ? 1.12 : 0.75;
			taper(x, 0.62, 0.61, 0.61, z - 0.62, 0.95, 8);
			taper(x, z, 0.58, 0.57, 0.4, 0.64, 1);
			for (const side of [-1, 1]) {
				box(x + 0.91, side * 0.13, z + 0.22, 1.22, 0.09, 0.1, 0);
				box(x + 0.48, side * 0.13, z + 0.2, 0.44, 0.16, 0.14, 8);
			}
		}
		taper(0.04, 1.87, 0.48, 0.48, 0.88, 0.23, 1);
		box(0.05, 0, 3.08, 0.39, 1.32, 0.24, 1);
		box(0.05, 0, 3.31, 0.05, 0.05, 0.68, 0);
		for (const side of [-1, 1]) {
			box(-1.38, side * 0.79, 0.78, 1.19, 0.32, 0.28, 4);
			box(-0.21, side * 0.57, 1.84, 0.07, 0.07, 1.02, 1);
			box(-3.34, side * 0.82, 0.63, 2.24, 0.05, 0.05, 2);
			for (let i = 0; i < 8; i++) box(-3.6 + i * 0.61, side * 0.992, 0.36, 0.1, 0.03, 0.09, 0);
			for (let i = 0; i < 4; i++) box(-0.23 + i * 0.37, side * 0.81, 1.42, 0.052, 0.05, 0.31, 1);
		}
	}
	return new Float32Array(out);
}
