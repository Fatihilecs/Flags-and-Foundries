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
import {test} from "node:test";
import {equal, ok, throws} from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {GameMap} from "../src/map/GameMap";
import {applyPreparedMap,preparedPath} from "../src/map/PreparedMap";

test("bundled routing tables match their dimensions, coasts and landing points", () => {
	for(const [id,width] of [["N858Os",1280],["zBgFOr",2560]] as const) {
		const bytes=gunzipSync(readFileSync("resources/"+preparedPath(id)));
		const map=new GameMap(id,width,1280,[]);
		applyPreparedMap(map,bytes);
		ok(map.boatTargets.size>0);
		equal(map.areaSizes[0],width*1280);
		for(const [tile,routes] of map.boatTargets){
			equal(map.getDistance(tile),0);
			for(const route of routes){
				equal(route.path[0],tile);
				equal(route.path[3],route.tile);
				equal(map.getDistance(route.tile),0);
			}
		}
		throws(()=>applyPreparedMap(map,bytes.subarray(0,32)));
	}
});
