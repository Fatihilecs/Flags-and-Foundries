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
