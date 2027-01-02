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
import {equal, deepEqual} from "node:assert/strict";
import {calculateBoatWaypoints, findStartingPoint} from "../src/map/area/BoatPathfinding";
import {GameMap} from "../src/map/GameMap";
import {initGameData} from "../src/game/GameData";
import {GameMode} from "../src/game/mode/GameMode";
import {territoryManager} from "../src/game/TerritoryManager";
import {ClientPlayer} from "../src/game/player/ClientPlayer";
import {playerManager} from "../src/game/player/PlayerManager";
import {HSLColor} from "../src/util/HSLColor";

function coast(water: number[], owned: number[]) {
	const types = [false, true].map(navigable => ({
		name: "tile", colorBase: "water", colorVariant: 0, navigable,
		conquerable: !navigable, expansionTime: 50, expansionCost: 50
	}));
	const map = new GameMap("test", 60, 5, types);
	for (const tile of water) {
		map.tiles[tile] = 1;
		map.distanceMap[tile] = -1;
	}
	initGameData(map, new class extends GameMode { getResult() { return null; } }(), true);
	territoryManager.reset();
	const player = new ClientPlayer(0, "test", new HSLColor(0, 1, 0.5));
	playerManager.init([player], 0, 1);
	for (const tile of owned) {
		territoryManager.tileOwners[tile] = player.id;
		player.addTile(tile);
	}
}

test("separate lakes without graph nodes cannot share a launch site", () => {
	coast([121, 122, 140, 141], [120]);
	equal(findStartingPoint(142), null);
	deepEqual(calculateBoatWaypoints(121, 142), []);
});

test("a coast across the 50-tile boundary uses the water side of the boundary", () => {
	coast([167, 168, 169], [166]);
	equal(findStartingPoint(170), 167);
	deepEqual(calculateBoatWaypoints(167, 170), [167, 168, 169, 170]);
});

test("no coast and no player shoreline both return null", () => {
	coast([121, 122], []);
	equal(findStartingPoint(123), null);
	equal(findStartingPoint(145), null);
});

test("a tile at the left edge cannot launch from the previous row", () => {
	coast([120, 121, 140], [119, 139]);
	equal(findStartingPoint(122), null);
});

test("a cross-area route requires a currently owned coast", () => {
	coast([168, 169, 170, 171, 172], [167]);
	equal(findStartingPoint(173), 168);
	const path = calculateBoatWaypoints(168, 173);
	equal(path[0], 168);
	equal(path.at(-1), 173);
	territoryManager.tileOwners[167] = territoryManager.OWNER_NONE;
	equal(findStartingPoint(173), null);
});

test("World routes cross the Bering Sea in both directions and a transport returns across the date line", async () => {
	const {readFileSync}=await import("node:fs");
	const {gunzipSync}=await import("node:zlib");
	const {applyPreparedMap,preparedPath}=await import("../src/map/PreparedMap");
	const {calculateSeaRoute}=await import("../src/map/area/BoatPathfinding");
	const {Boat}=await import("../src/game/boat/Boat");
	const {ok}=await import("node:assert/strict");
	const w=2560;
	const map=new GameMap("zBgFOr",w,1280,[false,true].map(navigable=>({
		name:"tile",colorBase:"water",colorVariant:0,navigable,conquerable:!navigable,expansionTime:50,expansionCost:50
	})));
	applyPreparedMap(map,gunzipSync(readFileSync("resources/"+preparedPath(map.id))));
	for(let i=0;i<map.tiles.length;i++) map.tiles[i]=Number(map.getDistance(i)<0);
	initGameData(map,new class extends GameMode {getResult(){return null;}}(),true);
	territoryManager.reset();
	const p=new ClientPlayer(0,"test",new HSLColor(0,1,.5));
	playerManager.init([p],0,1);
	const east=195*w+w-5, west=195*w+105;
	territoryManager.tileOwners[east-1]=0;
	p.addTile(east-1);
	const target=west+1;
	const launch=findStartingPoint(target);
	ok(launch!==null);
	const path=calculateBoatWaypoints(launch,target);
	equal(path[0],launch);
	equal(path.at(-1),target);
	for(const [a,b] of [[east,west],[west,east]]) {
		const route=calculateSeaRoute(a,b);
		equal(route[0],a);
		equal(route.at(-1),b);
		ok(route.length<160);
		for(let j=1;j<route.length;j++){
			const dx=Math.abs(route[j]%w-route[j-1]%w);
			ok(dx<=1 || dx===w-1);
			ok(Math.abs(Math.floor(route[j]/w)-Math.floor(route[j-1]/w))<=1);
			ok(map.getDistance(route[j])<0);
		}
	}
	p.removeTroops(950); // Keep the returned troops below the one-tile capacity.
	const before=p.getTroops();
	const boat=new Boat(p,path,17);
	for(let i=0;i<60 && boat.getX()>w/2;i++) boat.move();
	ok(boat.getX()<5);
	boat.recall();
	for(let i=0;i<80 && p.getTroops()===before;i++) boat.move();
	equal(p.getTroops(),before+17);
});
