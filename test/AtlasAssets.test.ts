import {test} from "node:test";
import {deepEqual, equal, ok} from "node:assert/strict";
import {readFileSync, readdirSync, statSync} from "node:fs";
import {join} from "node:path";
import {pageSpan, region} from "../src/renderer/TerrainGrid";
import {CityIndex, cityZoom, type Place} from "../src/renderer/MapDetails";
import {GlobeProjection} from "../src/game/action/GlobeProjection";

const root = join(__dirname, "..", "resources", "atlas");
const pages = [
	{map: "europe", width: 1280, height: 1280, resolution: 2},
	{map: "world", width: 2560, height: 1280, resolution: 1},
	{map: "regional", width: region.width*region.scale, height: region.height*region.scale, resolution: 1}
];

function pngSize(file: string) {
	const buffer = readFileSync(join(root,file));
	equal(buffer.readUInt32BE(0),0x89504e47);
	return [buffer.readUInt32BE(16),buffer.readUInt32BE(20)];
}

test("every atlas page and elevation sample ships with the client", () => {
	for (const {map,width,height,resolution} of pages) {
		const dir = join(root,map);
		const list = new Set(readdirSync(dir).filter(name => /^\d+\.webp$/.test(name)));
		const count = width*height/pageSpan**2;
		equal(list.size,count);
		for (let i=0; i<count; i++) ok(list.has(i+".webp"),map+"/"+i);
		equal(statSync(join(dir,"heights.bin")).size,width*height*resolution**2);
		if (map !== "regional") ok(statSync(join(dir,"base.webp")).size > 0);
	}
	deepEqual(pngSize("materials.png"),[1024,1024]);
	deepEqual(pngSize("europe/urban.png"),[2560,2560]);
	deepEqual(pngSize("world/urban.png"),[2560,1280+region.height*region.scale]);
});

test("searchable cities are in bounds and sorted by label priority", () => {
	for (const {map,width,height} of pages) {
		if (map === "regional") continue;
		const places: Place[] = JSON.parse(readFileSync(join(root,map,"places.json"),"utf-8"));
		ok(places.length > 1000);
		let prev = 5;
		for (const [x,y,priority,name,capital] of places) {
			ok(x>=0 && x<width && y>=0 && y<height,name);
			ok(priority>=0 && priority<=prev);
			ok(name.length>0 && (capital === 0 || capital === 1));
			prev = priority;
		}
		for (const city of ["Istanbul","Madrid","Geneva"]) ok(places.some(p => p[3] === city));
		if (map === "world") ok(places.some(p => p[3] === "Tbilisi"));
	}
});

test("city shortcuts account for Turkish input and the resolution of each map", () => {
	const world = new CityIndex(JSON.parse(readFileSync(join(root,"world","places.json"),"utf-8")),2560);
	equal(world.search(" İstanbul ")[0][3],"Istanbul");
	equal(world.search("canakkale")[0][3],"Çanakkale");
	equal(world.search("TİFLİS")[0][3],"Tbilisi");
	equal(world.search("Cenevre")[0][3],"Geneva");
	equal(world.search("  ").length,0);
	equal(world.search("a").length,4);
	equal(cityZoom(1280,800,950),9.6);
	equal(cityZoom(2560,1598.5,343),32);
	equal(cityZoom(2560,400,600),13);
});

test("the city index preserves priority and visible places while the globe moves", () => {
	const map = new GlobeProjection();
	map.reset(2560,1280,960,600);
	const places: Place[] = JSON.parse(readFileSync(join(root,"world","places.json"),"utf-8"));
	const cities = new CityIndex(places,2560);
	for (const [x,y] of [[0,100],[1598.5,343.27],[1253.79,352.7],[2430,1000]]) {
		map.flight({x,y,zoom:32,size:1})(1);
		const visible = cities.visible(map);
		ok(visible.length < places.length/4);
		for (let i=1; i<visible.length; i++) ok(visible[i-1][2]>=visible[i][2]);
		for (const p of places) {
			const pos = map.project(p[0],p[1]);
			if (pos && pos.x>0 && pos.x<960 && pos.y>0 && pos.y<600) ok(visible.includes(p),p[3]);
		}
	}
});
