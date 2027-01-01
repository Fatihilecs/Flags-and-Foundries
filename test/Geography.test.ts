import {test} from "node:test";
import {equal, ok, deepEqual} from "node:assert/strict";
import {Relief, weatherNoise} from "../src/renderer/Relief";
import {planLanes} from "../src/renderer/SeaLanes";
import {buildShip} from "../src/renderer/ShipModel";

test("Mesh is watertight, mountains rise above grass and sea stays at zero", () => {
	const tiles = new Uint16Array(128*64);
	const tileTypes = ["water","grass","mountain"].map((colorBase,id) => ({
		colorBase, id, colorVariant: 5, name: colorBase, navigable: id === 0,
		conquerable: id !== 0, expansionTime: 50, expansionCost: 50
	}));
	for (let i=0; i<tiles.length; i++) tiles[i] = i%128 < 40 ? 0 : i%128 < 80 ? 1 : 2;
	const mesh = new Relief({tiles,tileTypes,width:128,height:64},weatherNoise());
	equal(mesh.indices.length,mesh.columns*mesh.rows*6);
	ok(mesh.indices.every(i => i < mesh.vertices.length / 4));
	equal(mesh.heightAt(15,32),0);
	ok(mesh.heightAt(60,32) > 0);
	ok(mesh.heightAt(100,32) > mesh.heightAt(60,32));
	for (let i=0; i<=64; i++) equal(mesh.heightAt(0,i),mesh.heightAt(128,i));
});

test("Traffic stays offshore for complete loops, even across a narrow strait", () => {
	const width = 512, height = 512;
	const distanceMap = Int16Array.from({length: width*height},(_,i) => 8 - Math.abs(i%width-250));
	const lanes = planLanes({width,height,distanceMap});
	ok(lanes.length >= 2);
	deepEqual(lanes,planLanes({width,height,distanceMap}));
	for (const lane of lanes) {
		for (let t=0;t<2*Math.PI*lane.length/4.5;t+=.07) {
			const {x,y} = lane.at(t);
			ok(x>0 && y>0 && x<width && y<height);
			ok(distanceMap[Math.floor(x)+Math.floor(y)*width] < -12);
		}
	}
	distanceMap.fill(0);
	equal(planLanes({width,height,distanceMap}).length,0);
});

test("Both fleets have 3D geometry and transparent wakes before the opaque faces", () => {
	for (const merchant of [true,false]) {
		const data = buildShip(merchant);
		equal(data.length%12,0);
		ok(data.every(Number.isFinite));
		for (let i=0;i<data.length;i+=4) equal(data[i+3]>=10,i<24*4);
		ok(data.some((v,i) => i%4===2 && v>2));
	}
});

test("Culling preserves the center across the seam and reduces close-up geometry", async () => {
	const {GlobeProjection} = await import("../src/game/action/GlobeProjection");
	const width=1024, height=512;
	const tileTypes = [{name:"water",colorBase:"water",colorVariant:0,navigable:true,conquerable:false,expansionCost:0,expansionTime:0,id:0}];
	const mesh = new Relief({width,height,tiles:new Uint16Array(width*height),tileTypes},weatherNoise());
	const camera = new GlobeProjection();
	camera.reset(width,height,720,460);
	camera.radius *= 20;
	for (const longitude of [0,Math.PI-.005,-Math.PI+.005]) {
		camera.longitude = longitude;
		const center = camera.index(360,230);
		const col = Math.floor(center%width / 4), row = Math.floor(center/width / 4);
		const vertex = col + (mesh.columns+1)*row;
		let seen = false, drawn = 0;
		mesh.visible(camera,0,0,720,460,(start,count) => {
			drawn += count;
			if (mesh.indices.subarray(start,start+count).includes(vertex)) seen = true;
		});
		ok(seen);
		ok(drawn < mesh.indices.length/2);
	}
});

test("Every strategic site has finite solid geometry and a player flag", async () => {
	const {buildSite} = await import("../src/renderer/BuildingModel");
	const {buildings} = await import("../src/game/strategy/Balance");
	for(const kind of Object.keys(buildings) as (keyof typeof buildings)[]) {
		const data = buildSite(kind);
		equal(data.length%12,0);
		ok(data.every(Number.isFinite));
		ok(data.some((v,i)=> i%4===3 && v===3));
		ok(data.some((v,i)=> i%4===2 && v>=3));
	}
	ok(buildShip(false,true).length !== buildShip(false).length);
});
