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
import {GlobeProjection} from "../src/game/action/GlobeProjection";
import {atlasName, atlasSlots, detailLevel, nearbyPages, pageSpan, patchCells, patchIndices, region, regionalPage, TerrainGrid, visibleBlocks} from "../src/renderer/TerrainGrid";

test("only use registered imagery on matching maps", () => {
	equal(atlasName("N858Os",1280,1280),"europe");
	equal(atlasName("zBgFOr",2560,1280),"world");
	equal(atlasName("N858Os",2560,1280),null);
	equal(atlasName("custom",1280,1280),null);
	throws(() => new TerrainGrid(1280,1280,new Uint8Array(5)));
});

test("LOD transitions retain both the projected height and a watertight grid", () => {
	const indices = patchIndices();
	equal(indices.length,patchCells*patchCells*6);
	ok(indices.every(i => i < (patchCells+1)**2));
	const g = new TerrainGrid(64,64,Uint8Array.from({length:128*128},(_,i) => (37*i+9)%256));
	for (const z of [1.25,2.5,5,10,60]) {
		const {step,blend} = detailLevel(z,2);
		ok(1280%(step*patchCells) === 0);
		ok(blend >= 0 && blend <= 1);
		for (let x=0; x<64; x+=.4) {
			const y = (x*5.2)%64;
			const h = g.heightAt(x,y,z);
			ok(h>=0 && h<=g.factor);
			ok(Math.abs(g.heightAt(x,y,z+.00001)-h)<1e-8);
			ok(Math.abs(g.heightAt(x,y,z-.00001)-h)<1e-8);
		}
		equal(g.heightAt(0,32,z),0);
		equal(g.heightAt(64,32,z),0);
	}
});

test("camera culling keeps visible geometry including seam, limb and pole picks", () => {
	for (const width of [1280,2560]) {
		const map = new GlobeProjection();
		map.reset(width,1280,1000,620);
		for (const zoom of [.6,1.3,2.7,5.1,11,31,110]) {
			const span = patchCells * detailLevel(zoom,width===1280?2:1).step;
			map.radius = zoom*width/map.spanX;
			for (const lat of [0,.87,map.spanY/2-.004]) {
				map.longitude = map.spanX/2-.01;
				map.latitude = lat;
				const seen = new Set<number>();
				visibleBlocks(map,span,0,0,1000,620,(x,y) => seen.add(x+y*width));
				const keys = nearbyPages(map);
				ok(keys.length <= atlasSlots);
				ok(keys.every(p => p>=0 && (p<width*1280/(pageSpan*pageSpan) ||
					(width === 2560 && p>=region.offset && regionalPage(p)<288 && p%32<24))));
				for (let y=5; y<620; y+=89) {
					for (let x=5; x<1000; x+=99) {
						const cell = map.index(x,y);
						if (cell < 0) continue;
						const key = Math.floor(cell%width/span)*span + Math.floor(cell/width/span)*span*width;
						ok(seen.has(key));
						let picked = false;
						visibleBlocks(map,span,x-500,y-310,1,1,(a,b) => {
							if (a+b*width === key) picked = true;
						});
						ok(picked);
					}
				}
			}
		}
	}
});

test("city flight lands at the same tactical zoom on phone and desktop", () => {
	for (const width of [390,1440]) {
		const map = new GlobeProjection();
		map.reset(1280,1280,width,840);
		map.flight({x:983.1,y:965.1,size:1,zoom:9.6})(1);
		ok(Math.abs(map.zoom-9.6) < 1e-8);
		equal(map.index(width/2,420),965*1280+983);
	}
});

test("the detailed World window is registered and fades into global data on all sides", () => {
	const g = new TerrainGrid(2560,1280,new Uint8Array(2560*1280));
	g.regional = new Uint8Array(region.width*region.height*region.scale**2).fill(255);
	for (const [x,y] of [[1200,200],[1680,200],[1410,160],[1410,400],[400,650]]) {
		equal(g.heightAt(x,y,31),0);
	}
	equal(g.heightAt(1598.5,343,10),0);
	ok(g.heightAt(1598.5,343,16)>0 && g.heightAt(1598.5,343,16)<g.factor);
	equal(g.heightAt(1598.5,343,23),g.factor);
	const map = new GlobeProjection();
	map.reset(2560,1280,1000,620);
	map.flight({x:1598.5,y:343.27,size:1,zoom:32})(1);
	const pages = nearbyPages(map);
	ok(pages.some(id => id>=region.offset && regionalPage(id) === 235));
	equal(new Set(pages).size,pages.length);
	ok(pages.length<=atlasSlots);
});

test("CPU sampling of variable-height meshes remains finite at planetary edges", () => {
	const grid = new TerrainGrid(2560,1280,new Uint8Array(2560*1280).fill(80));
	grid.regional = new Uint8Array(region.width*region.height*region.scale**2);
	for (const z of [3,6,9,15,27,130]) {
		for (const x of [0,.2,.75,500,2559.85,2560]) {
			for (const y of [0,.2,1,400,1279.95,1280]) {
				const h = grid.heightAt(x,y,z);
				ok(h>=0 && h<=grid.factor);
			}
		}
	}
});

test("close views keep every visible page without loading the surrounding ring", () => {
	const map = new GlobeProjection();
	map.reset(2560,1280,960,640);
	map.flight({x:2496,y:186,size:1,zoom:100})(1);
	const pages=nearbyPages(map);
	equal(pages.length,1);
	for (const x of [0.2,2496,1300,2559.9]) {
		map.flight({x,y:186,size:1,zoom:45})(1);
		const selected=new Set(nearbyPages(map));
		for(let j=1;j<640;j+=23) for(let i=1;i<960;i+=23) {
			const t=map.index(i,j);
			if(t>=0) ok(selected.has(Math.floor(t%2560/80)+32*Math.floor(t/2560/80)));
		}
	}
});

test("panning cancels old detail fetches and allows immediate re-entry", async () => {
	const {TerrainPages}=await import("../src/renderer/TerrainPages");
	const requests: AbortSignal[]=[];
	const original=globalThis.fetch;
	globalThis.fetch=(_,options)=>new Promise((_resolve,reject)=>{
		const signal=options!.signal!;
		requests.push(signal);
		signal.addEventListener("abort",()=>reject(signal.reason));
	});
	const raw=new Proxy({},{get:()=>()=>({})});
	const ctx={raw,createTexture:()=>({}),bindTexture:()=>{},deleteTexture:()=>{}};
	const map=new GlobeProjection();
	map.reset(2560,1280,960,640);
	const cache=new TerrainPages(ctx as never,"/atlas/world",2560,1280);
	try {
		for(const x of [2496,512,2496]) {
			map.flight({x,y:186,size:1,zoom:100})(1);
			cache.bind(map,0);
			equal(requests.filter(s=>!s.aborted).length,1);
		}
		equal(requests.length,3);
		map.flight()(1);
		cache.bind(map,1);
		ok(requests.every(s=>s.aborted));
	} finally {
		cache.dispose();
		globalThis.fetch=original;
	}
});
