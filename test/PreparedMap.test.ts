import {test} from "node:test";
import {equal, ok, throws} from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {GameMap} from "../src/map/GameMap";
import {applyPreparedMap,preparedPath} from "../src/map/PreparedMap";

test("bundled routing tables match their dimensions, coasts and landing points", () => {
	for(const [id,width] of [["N858Os",1280],["zBgFOr",2560]] as const) {
		const bytes=gunzipSync(readFileSync("resources"+preparedPath(id)));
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
