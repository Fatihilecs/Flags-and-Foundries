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
// Run with node_modules/.bin/tsx scripts/prepare-routes.ts after updating bundled maps.
import {readFileSync, writeFileSync} from "node:fs";
import {gzipSync, gunzipSync} from "node:zlib";
import {deepStrictEqual} from "node:assert";
import {GameMap} from "../src/map/GameMap";
import {encodeMap,decodeMap} from "../src/map/codec/MapCodec";
import {applyPreparedMap,preparedPath} from "../src/map/PreparedMap";

for (const [id,name,width] of [["N858Os","Europe",1280],["zBgFOr","World",2560]] as const) {
 const grid=readFileSync("build/"+name+".raw");
 deepStrictEqual(grid.length,width*1280);
 // Preserve the final water cell of the shipped Europe grid (v0 vertical codec).
 if(name==="Europe")grid[grid.length-1]=0;
 const rules=JSON.parse(readFileSync("resources/maps/"+name+".json","utf8")).tiles;
 const encoded=encodeMap({width,height:1280,tiles:Uint16Array.from(grid),
   types:rules.map((t:object)=>({expansionTime:50,expansionCost:50,...t}))});
 const {height,types,tiles}=decodeMap(encoded);
 deepStrictEqual(tiles,Uint16Array.from(grid));
 writeFileSync("resources/maps/"+id+".bin",encoded);
	const map = new GameMap(id,width,height,types);
	tiles.forEach((tile,i)=>map.setTileId(i,tile));
	console.time(id);
	map.calculateAreaMap();
	map.calculateDistanceMap();
	console.timeEnd(id);
	const file = "resources/"+preparedPath(id);
	const output = gzipSync(Buffer.concat([
		Buffer.from(map.areaMap.buffer), Buffer.from(map.distanceMap.buffer), Buffer.from(map.tileInfluence.buffer),
		Buffer.from(JSON.stringify({sizes:map.areaSizes,targets:[...map.boatTargets]}))
	]));
	const restored = new GameMap(id,width,height,types);
	applyPreparedMap(restored,gunzipSync(output));
	for (const key of ["areaMap","distanceMap","tileInfluence","areaSizes"] as const) deepStrictEqual(restored[key],map[key]);
	deepStrictEqual([...restored.boatTargets],[...map.boatTargets]);
	writeFileSync(file,output);
	console.log(file,output.length);
}
