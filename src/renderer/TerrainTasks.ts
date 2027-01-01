import type {GameMap} from "../map/GameMap";
import type {Strategy} from "../game/strategy/Strategy";
import {weatherNoise} from "./Relief";
import {planLanes,SeaLane} from "./SeaLanes";

let noise:Uint8Array | undefined;
let worker:Worker | undefined;
function start() {
	try {
		return new Worker(new URL("./TerrainWorker.ts",import.meta.url),{name:"terrain"});
	} catch { return undefined; }
}
export function stopTerrainTasks() {
	worker?.terminate();
	worker = undefined;
}

// Prepare noise while the menu is open. No match waits on the worker.
worker = start();
if (worker) {
	worker.onmessage = e => { noise ??= e.data.noise; };
	worker.onerror = stopTerrainTasks;
	worker.postMessage("noise");
}

export function terrainNoise() {
	return noise ??= weatherNoise();
}

export function planCoast(map:GameMap, match:Strategy | undefined, ready:(lanes:SeaLane[])=>void) {
	const job = worker ??= start();
	if (!job) return ready(planLanes(map));
	job.onerror = () => {
		if (worker !== job) return;
		stopTerrainTasks();
		ready(planLanes(map));
	};
	job.onmessage = ({data}) => {
		if (worker !== job) return;
		if (data.noise) {
			noise ??= data.noise;
			return;
		}
		if (match) match.docks = data.docks;
		ready(data.lanes.map((lane:SeaLane) => Object.assign(Object.create(SeaLane.prototype),lane)));
		stopTerrainTasks();
	};
	// Transfer a private copy. The simulation owns the live distance map.
	const distanceMap = map.distanceMap.slice();
	job.postMessage({width:map.width,height:map.height,distanceMap,wrap:!!match?.world.wrapSea},[distanceMap.buffer]);
}
