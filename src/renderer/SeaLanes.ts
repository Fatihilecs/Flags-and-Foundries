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
import type {GameMap} from "../map/GameMap";

/** Cosmetic shipping only. Never register these routes with the simulation. */
export class SeaLane {
	constructor(readonly x: number, readonly y: number, readonly length: number,
		readonly beam: number, readonly angle: number, readonly phase: number) {}

	at(seconds: number) {
		const t = seconds * 4.5 / this.length + this.phase;
		const u = this.length * Math.cos(t), v = this.beam * Math.sin(t);
		const c = Math.cos(this.angle), s = Math.sin(this.angle);
		return {x: this.x + u*c - v*s, y: this.y + u*s + v*c};
	}
}

export function planLanes(map: Pick<GameMap, "width" | "height" | "distanceMap">) {
	const lanes: SeaLane[] = [];
	let state = 58607;
	function random() {
		state = Math.imul(state, 16807) >>> 0;
		return state / 4294967296;
	}
	const limit = map.width === map.height ? 12 : 32;
	for (let trial = 0; trial < 2400 && lanes.length < limit; trial++) {
		const x = random()*map.width, y = random()*map.height;
		if (y < 0.09*map.height || y > 0.91*map.height) continue;
		const length = 32 + random()*76, beam = length * (.25 + random()*.26);
		if (lanes.some(l => Math.hypot(x-l.x,y-l.y) < length+l.length+60)) continue;
		const lane = new SeaLane(x,y,length,beam,random()*Math.PI,random()*Math.PI*2);
		let clear = true;
		// Sample at most one tile apart with a coastal buffer for hull and wake.
		for (let step = 0; step <= Math.ceil(length*2*Math.PI); step++) {
			const point = lane.at(step/4.5);
			if (point.x < 16 || point.x >= map.width-16 || point.y < 16 || point.y >= map.height-16 ||
				map.distanceMap[Math.floor(point.x) + Math.floor(point.y)*map.width] > -17) {
				clear = false;
				break;
			}
		}
		if (clear) lanes.push(lane);
	}
	return lanes;
}
