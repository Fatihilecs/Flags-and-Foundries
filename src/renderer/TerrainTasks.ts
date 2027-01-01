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
