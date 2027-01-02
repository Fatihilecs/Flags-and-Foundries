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
// Compare ordered water paths across revisions. Run from the project root.
import {mapBytes} from "./measurement-map";
import {readFileSync, mkdirSync, writeFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {calculateSeaRoute} from "../src/map/area/BoatPathfinding";
import {areaCalculator} from "../src/map/area/AreaCalculator";
import {decodeMap} from "../src/map/codec/MapCodec";
import {GameMap} from "../src/map/GameMap";
import {applyPreparedMap, preparedPath} from "../src/map/PreparedMap";
import {initGameData} from "../src/game/GameData";
import {GameMode} from "../src/game/mode/GameMode";
import {territoryManager} from "../src/game/TerritoryManager";

const folder = process.argv[2];
const pairs = Number(process.argv[3] ?? 500);
if (!Number.isSafeInteger(pairs) || pairs < 1) throw new Error("Expected a positive count");
if (folder) mkdirSync(folder, {recursive: true});
for (const id of ["zBgFOr", "N858Os"]) {
	const {width, height, types, tiles} = decodeMap(mapBytes(id));
	const map = new GameMap(id, width, height, types);
	map.tiles.set(tiles);
	applyPreparedMap(map, gunzipSync(readFileSync("resources/" + preparedPath(id))));
	initGameData(
		map,
		new (class extends GameMode {
			getResult() {
				return null;
			}
		})(),
		true,
	);
	territoryManager.reset();
	areaCalculator.preprocessMap();
	let seed = 407;
	function random(max: number) {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return Math.floor((seed / 4294967296) * max);
	}
	const ports: number[] = [];
	while (ports.length < 200) {
		const tile = random(width * height);
		if (map.getDistance(tile) === -1) ports.push(tile);
	}
	const routes = [];
	const times = [];
	for (let i = 0; i < pairs; i++) {
		const a = ports[random(ports.length)],
			b = ports[random(ports.length)];
		const start = performance.now();
		const path = calculateSeaRoute(a, b);
		times.push(performance.now() - start);
		routes.push(path);
	}
	times.sort((a, b) => a - b);
	console.log(
		JSON.stringify({
			id,
			pairs,
			found: routes.filter((p) => p.length > 0).length,
			total: times.reduce((a, b) => a + b, 0),
			p50: times[Math.floor(pairs * 0.5)],
			p95: times[Math.floor(pairs * 0.95)],
			max: times[pairs - 1],
		}),
	);
	if (folder) writeFileSync(folder + "/" + id + ".json", JSON.stringify(routes));
}
