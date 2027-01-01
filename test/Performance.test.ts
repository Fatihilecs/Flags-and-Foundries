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
import {equal,ok,deepEqual} from "node:assert/strict";
import {dockDirections,dockAt} from "../src/game/strategy/Coast";
import {Strategy} from "../src/game/strategy/Strategy";
import {buildShip} from "../src/renderer/ShipModel";
import {buildSite} from "../src/renderer/BuildingModel";
import {buildings,type Kind} from "../src/game/strategy/Balance";
import {MapResolution} from "../src/renderer/MapResolution";

test("worker coastline matches live AI port selection on borders, islands and wrapped seas",()=>{
	const width = 4;
	const distance = new Int16Array(12);
	for (const wrapSea of [false,true]) {
		const game = Object.assign(Object.create(Strategy.prototype),{
			world:{width,wrapSea,owners:distance,water:(n:number)=>distance[n]<0}
		});
		for(let mask=0;mask<4096;mask++) {
			for(let i=0;i<12;i++) distance[i]=mask & (1<<i) ? -1 : 1;
			const coast = dockDirections(distance,width,wrapSea);
			for (let i=0;i<12;i++) equal(dockAt(i,width,coast[i]),game.dock(i));
		}
	}
});

test("distant ship LOD retains wake, flag and triangles with fewer vertices",()=>{
	for (const [merchant,transport] of [[false,false],[true,false],[false,true]]) {
		const full = buildShip(merchant,transport), low = buildShip(merchant,transport,true);
		ok(low.length < full.length/2);
		equal(low.length%12,0);
		deepEqual(low.slice(0,96),full.slice(0,96));
		ok(low.some((v,i)=>i%4===3 && v===3));
	}
	for(const name of Object.keys(buildings) as Kind[]) {
		const site=buildSite(name,true);
		ok(site.length>0 && site.length<=buildSite(name).length);
		equal(site.length%12,0);
		ok(site.every(Number.isFinite));
	}
});

test("slow software rendering reduces mesh and pixel work only during motion",()=>{
	const view=new MapResolution(true);
	const density=view.density(960,640,1);
	for (let i=0;i<6;i++) {view.move(); view.frame(i*120);}
	equal(view.terrainScale,.5);
	ok(view.density(960,640,1)<density);
	view.frame(720);
	view.frame(840);
	equal(view.density(960,640,1),density);
	equal(view.terrainScale,1);
});

test("30 FPS limit can recover after sustained GPU load",()=>{
	const view=new MapResolution();
	for(let i=0;i<20;i++)view.frame(i*75,false,30);
	equal(view.density(390,740,2),1);
	for(let i=0;i<100;i++)view.frame(1500+i*33.34,false,30);
	equal(view.density(390,740,2),2);
});
