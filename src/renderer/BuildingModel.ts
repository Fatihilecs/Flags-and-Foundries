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
import type {Kind} from "../game/strategy/Balance";

type V = [number, number, number];

// Shared local axes and material palette with ShipModel. Ground is z=0.
export function buildSite(kind: Kind, distant = false) {
	const out: number[] = [];
	function tri(a: V, b: V, c: V, m: number) {
		for (const v of [a, b, c]) out.push(...v, m);
	}
	function quad(a: V, b: V, c: V, d: V, m: number) {
		tri(a, b, c, m);
		tri(a, c, d, m);
	}
	function box(x: number, y: number, z: number, l: number, w: number, h: number, m: number, shift = 0) {
		const ring = (u: number, v: number): V[] => [
			[u - l / 2, y - w / 2, v],
			[u + l / 2, y - w / 2, v],
			[u + l / 2, y + w / 2, v],
			[u - l / 2, y + w / 2, v],
		];
		const a = ring(x, z),
			b = ring(x + shift, z + h);
		quad(b[0], b[1], b[2], b[3], m);
		for (let i = 0; i < 4; i++) quad(a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i], m);
	}
	function drum(x: number, y: number, z: number, r: number, h: number, m: number, top = r) {
		const segments = distant ? 6 : 12;
		const pt = (i: number, radius: number, v: number): V => [
			x + radius * Math.cos((i * 2 * Math.PI) / segments),
			y + radius * Math.sin((i * 2 * Math.PI) / segments),
			v,
		];
		for (let i = 0; i < segments; i++) {
			const a = pt(i, top, z + h),
				b = pt(i + 1, top, z + h);
			quad(pt(i, r, z), pt(i + 1, r, z), b, a, m);
			tri(a, b, [x, y, z + h], m);
		}
	}
	function hall(x: number, y: number, w: number, h: number) {
		box(x, y, 0, w, 2, h, 13);
		for (const side of [-1, 1]) {
			const a: V = [x - w / 2, y + side, h],
				b: V = [x + w / 2, y + side, h];
			quad(a, b, [b[0], y, h + 0.6], [a[0], y, h + 0.6], 4);
			tri([x + (side * w) / 2, y - 1, h], [x + (side * w) / 2, y + 1, h], [x + (side * w) / 2, y, h + 0.6], 13);
		}
		box(x, y + 1, h * 0.45, w * 0.84, 0.04, 0.31, 0);
	}
	box(0, 0, -0.65, 7.8, 6.6, 0.67, 1);
	box(0, 0, 0.02, 7.45, 6.25, 0.05, 14);
	if (kind === "city") {
		for (const [x, y, h, w] of [
			[-2.55, -1.55, 3, 1.44],
			[-0.65, -1.52, 6, 1.7],
			[1.58, -1.46, 4.2, 1.95],
			[2.1, 1.32, 2.3, 1.43],
			[-2.45, 1.3, 1.65, 1.5],
		]) {
			box(x, y, 0, w, 1.68, h, 13);
			for (let z = 0.62; z < h - 0.18; z += distant ? 1.2 : 0.6) box(x, y, z, w + 0.04, 1.72, 0.32, 5);
			box(x, y, h, w + 0.16, 1.78, 0.14, 2);
			box(x - 0.1, y, h + 0.14, w * 0.55, 0.83, 0.36, 1);
		}
		hall(-0.3, 1.42, 1.9, 1.7);
		for (const x of [-3, -1.7, -0.4, 0.9, 2.2]) drum(x, 2.8, 0.1, 0.35, 0.97, 15, 0.05);
	} else if (kind === "factory") {
		for (const y of [-1.8, 0.33]) hall(-1.15, y, 4.4, 1.9);
		for (const y of [-1.83, 0.12]) {
			drum(2.31, y, 0, 0.61, 5, 4, 0.35);
			for (const z of [3.5, 4.4]) drum(2.31, y, z, 0.45, 0.38, 2, 0.42);
			drum(2.31, y, 5, 0.38, 0.15, 0);
		}
		for (const x of [-2.54, -0.77, 0.99]) drum(x, 2.28, 0, 0.74, 1.6, 1);
	} else if (kind === "port") {
		hall(-1.35, -1.74, 4, 1.75);
		for (const x of [-2.8, -1.7, -0.6])
			for (const y of [0.33, 1.54]) box(x, y, 0, 0.97, 1.12, 0.93, 4 + Math.round(x + 3));
		for (const dx of [-1, 1]) box(2.13 + dx * 0.83, 0, 0, 0.35, 0.73, 3.95, 6, -dx * 0.8);
		box(2.15, 0, 3.95, 0.52, 6, 0.34, 6);
		box(2.15, -2.36, 4.28, 1, 1.25, 0.72, 0);
		box(2.15, 2.74, 2, 0.08, 0.08, 2, 0);
		box(2.15, 2.74, 1.36, 1.38, 0.64, 0.68, 3);
	} else if (kind === "fort") {
		box(0, 0, 0, 6.47, 5, 1.23, 13);
		box(0, 0, 1.23, 6, 4.6, 0.14, 15);
		for (const x of [-2.9, 2.9])
			for (const y of [-2, 2]) {
				drum(x, y, 0, 0.92, 2.31, 1, 0.76);
				drum(x, y, 2.31, 0.76, 0.28, 0);
				drum(x, y, 2.59, 0.9, 0.41, 13, 0.63);
			}
		hall(0, 0, 3.36, 2.6);
		box(0, 2.51, 0, 1.54, 0.1, 1.2, 0);
	} else if (kind === "silo") {
		drum(0, 0, 0, 2.96, 0.55, 13);
		drum(0, 0, 0.55, 2.48, 0.13, 0);
		drum(0, 0, 0.68, 0.89, 3.64, 2);
		drum(0, 0, 3.5, 0.9, 0.35, 4);
		drum(0, 0, 4.32, 0.89, 1.88, 4, 0.05);
		for (const x of [-2.24, 2.24]) box(x, 0, 0.68, 1.15, 3.9, 0.28, 1);
	} else {
		drum(0, 0, 0, 2.71, 0.62, 1);
		box(0, 0, 0.62, 3.5, 3.6, 1.4, 15);
		for (const y of [-1.32, -0.44, 0.44, 1.32]) {
			box(-2, y, 1.1, 1, 0.76, 3.26, 15, 3.66);
			box(1.66, y, 4.36, 1, 0.76, 0.22, 6, 0.24);
			box(1.9, y, 4.58, 0.88, 0.68, 0.1, 0, 0.12);
		}
	}
	box(-3.47, 2.67, 0, 0.083, 0.083, 3.74, 0);
	box(-2.77, 2.67, 2.83, 1.42, 0.09, 0.89, 3);
	return new Float32Array(out);
}
