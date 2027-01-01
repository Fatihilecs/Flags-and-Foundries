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
