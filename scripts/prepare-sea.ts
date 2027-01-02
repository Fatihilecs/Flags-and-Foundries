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
// Rebuild the optional navigation cache from this checkout's own map grids.
import {readFileSync, writeFileSync} from "node:fs";
import {gzipSync, gunzipSync} from "node:zlib";
import {deepStrictEqual, ok} from "node:assert";
import {mapBytes} from "./measurement-map";
import {GameMap} from "../src/map/GameMap";
import {decodeMap} from "../src/map/codec/MapCodec";
import {initGameData} from "../src/game/GameData";
import {GameMode} from "../src/game/mode/GameMode";
import {territoryManager} from "../src/game/TerritoryManager";
import {areaCalculator} from "../src/map/area/AreaCalculator";
import {applyPreparedMap, preparedPath} from "../src/map/PreparedMap";
import {encodeSea, installSea, readySea, seaPath} from "../src/map/PreparedSea";

for (const id of ["N858Os", "zBgFOr"]) {
	const encoded = mapBytes(id);
	const file = "resources/" + seaPath(id);
	const {width, height, tiles, types} = decodeMap(encoded);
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
	const started = performance.now();
	areaCalculator.preprocessMap();
	const buildMs = performance.now() - started;
	const raw = encodeSea(map, encoded, areaCalculator.AREA_SIZE, areaCalculator);
	const check = process.argv.includes("--check");
	const compressed = check ? readFileSync(file) : gzipSync(raw, {level: 9});
	const load = performance.now();
	ok(installSea(map, encoded, gunzipSync(compressed), areaCalculator.AREA_SIZE));
	const loadMs = performance.now() - load;
	const restored = readySea(map)!;
	deepStrictEqual(encodeSea(map, encoded, areaCalculator.AREA_SIZE, restored), raw);
	if (!check) writeFileSync(file, compressed);
	console.log(
		JSON.stringify({
			id,
			areas: restored.nodeIndex.length,
			bytes: compressed.length,
			buildMs,
			loadMs,
			verified: true,
		}),
	);
}
