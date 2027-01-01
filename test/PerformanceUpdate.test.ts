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
import {ok, equal, deepEqual} from "node:assert/strict";
import {timing, graph, recommend} from "../src/performance/FrameStats";
import {GpuTimer} from "../src/performance/GpuTimer";
import {RangeGrid} from "../src/game/strategy/RangeGrid";
import {TileUpdates} from "../src/renderer/manager/TileUpdates";
import {MapResolution} from "../src/renderer/MapResolution";
import {GlobeProjection} from "../src/game/action/GlobeProjection";
import {visibleSites} from "../src/renderer/VisibleSites";
import type {Site, Strategy} from "../src/game/strategy/Strategy";
import {seaDelta} from "../src/map/SeaGeometry";

function sequence() {
	let seed = 97;
	return (n: number) => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return Math.floor((seed * n) / 4294967296);
	};
}

test("broad phase preserves whole-list target order, range and date line after movement and sinking", () => {
	const rand = sequence();
	for (const [w, h, r] of [
		[2560, 1280, 130],
		[1280, 1280, 140],
		[31, 200, 50],
		[103, 69, 12],
	]) {
		for (const wrap of [true, false]) {
			const units = Array.from({length: 385}, (_, index) => ({tile: rand(w * h), index}));
			units[31].tile = w - 1;
			units[32].tile = 1;
			units[63].tile = w - 2;
			const grid = new RangeGrid<(typeof units)[number]>(w, h, r, wrap, (unit) => unit.tile);
			for (let i = 0; i < 250; ++i) {
				const tile = i % 13 === 0 ? 0 : i % 9 === 0 ? w * h - 1 : rand(w * h);
				const inside = (p: {tile: number}) => {
					const x = (p.tile % w) - (tile % w);
					const y = Math.floor(p.tile / w) - Math.floor(tile / w);
					return (wrap ? seaDelta(x, w) : x) ** 2 + y * y <= r * r;
				};
				deepEqual(grid.near(units, tile).filter(inside), units.filter(inside));
				const index = rand(units.length);
				const next = rand(w * h);
				grid.move(index, units[index].tile, next);
				units[index].tile = next;
				if (i % 23 === 0) units.splice(rand(units.length), 1);
				if (i % 60 === 0) {
					units.reverse();
					grid.reset();
				}
			}
			equal(grid.near(units.slice(0, 12), 0).length, 12);
		}
	}
});

test("tile upload buffers grow and reuse storage without losing successive writes", () => {
	const queue = new TileUpdates();
	for (let i = 0; i < 100000; i++) queue.push(i % 755, 65536 + i);
	equal(queue.count, 100000);
	equal(queue.tiles[99999], 99999 % 755);
	equal(queue.updates[99999], 65536 + 99999);
	queue.clear();
	const saved = queue.tiles.buffer;
	equal(queue.updates.length, 0);
	queue.push(0, 65535);
	queue.push(0, 2);
	deepEqual(Array.from(queue.tiles), [0, 0]);
	deepEqual(Array.from(queue.updates), [65535, 2]);
	equal(queue.tiles.buffer, saved);
	queue.clear(true);
	equal(queue.tiles.buffer.byteLength, 4096);
});

test("frame statistics count slowest 1%, ignore invalid intervals and preserve multi-second stalls", () => {
	const t = timing([NaN, -1, 0, Infinity, ...Array(198).fill(10), 50, 150]);
	equal(t.frames, 200);
	equal(t.low, 10);
	equal(t.p95, 10);
	equal(t.slow, 1);
	equal(t.duration, 2180);
	ok(Math.abs(t.fps - 200000 / 2180) < 1e-8);
	deepEqual(graph([2000, 500, 500], 3), [0.5, 0.5, 2]);
	equal(timing([]).fps, 0);
});

test("suggested cap respects slow phases, incomplete samples and the user's cap", () => {
	const sixty = timing(Array(3600).fill(1000 / 60)),
		slow = timing(Array(300).fill(40));
	equal(recommend(sixty, [sixty], 0), 60);
	equal(recommend(sixty, [sixty], 30), 30);
	equal(recommend(sixty, [sixty, slow], 60), 0);
	equal(recommend(slow, [slow], 0), 0);
	const cadence = timing(Array.from({length: 2700}, (_, i) => (i % 3 === 0 ? 1000 / 30 : 1000 / 60)));
	equal(recommend(cadence, [cadence], 0), 45);
});

test("GPU timer never reads an unfinished or disjoint query, and releases a pending one", () => {
	let ready = false,
		disjoint = false,
		reads = 0,
		released = 0,
		starts = 0;
	const gl = {
		getExtension: () => ({GPU_DISJOINT_EXT: 2, TIME_ELAPSED_EXT: 3}),
		isContextLost: () => false,
		QUERY_RESULT_AVAILABLE: 1,
		QUERY_RESULT: 4,
		createQuery: () => ({}),
		beginQuery: () => starts++,
		endQuery: () => {},
		deleteQuery: () => released++,
		getParameter: () => disjoint,
		getQueryParameter: (_: unknown, key: number) => {
			if (key === 1) return ready;
			reads++;
			return 1400000;
		},
	};
	const timer = new GpuTimer(gl as unknown as WebGL2RenderingContext);
	equal(timer.begin(0), undefined);
	timer.end();
	equal(timer.begin(450), undefined);
	timer.end();
	equal(reads, 0);
	ready = disjoint = true;
	equal(timer.begin(550), undefined);
	timer.end();
	equal(reads, 0);
	disjoint = false;
	equal(timer.begin(1000), 1.4);
	timer.end();
	timer.dispose();
	equal(starts, released);
	equal(reads, 1);
	const unsupported = new GpuTimer({getExtension: () => null} as unknown as WebGL2RenderingContext);
	equal(unsupported.begin(0), undefined);
	unsupported.dispose();
});

test("a benchmark or stressful previous match cannot leave the next map downscaled", () => {
	const resolution = new MapResolution();
	for (let i = 0; i < 100; i++) resolution.frame(i * 55);
	ok(resolution.terrainScale < 1);
	resolution.reset();
	equal(resolution.terrainScale, 1);
	equal(resolution.density(812, 375, 2), new MapResolution().density(812, 375, 2));
});

test("3D building culling includes all visible sites after zoom, pitch, resize and ownership updates", () => {
	const rand = sequence();
	for (const w of [1280, 2560]) {
		const globe = new GlobeProjection();
		globe.reset(w, 1280, 844, 390);
		const sites = new Map<number, Site>();
		for (let i = 0; i < 2800; i++) {
			const tile = rand(w * 1280);
			sites.set(tile, {tile, finish: 0, level: 1, kind: "city", owner: 0, slots: [], dock: -1});
		}
		const game = {
			sites,
			width: w,
			siteRevision: 0,
			x: (t: number) => t % w,
			y: (t: number) => Math.floor(t / w),
		} as Strategy;
		for (let i = 0; i < 68; i++) {
			if (i === 22) globe.resize(1280, 720);
			globe.flight({x: rand(w), y: rand(1280), zoom: 4 + rand(75), size: 10})(1);
			const pose = globe.revision;
			equal(pose, globe.revision);
			const visible = new Set(visibleSites(game, globe));
			ok(visible.size < sites.size);
			for (const site of sites.values()) {
				const q = globe.project(game.x(site.tile) + 0.5, game.y(site.tile) + 0.5);
				if (
					q &&
					q.x >= -40 &&
					q.y >= -40 &&
					q.x <= globe.centerX * 2 + 40 &&
					q.y <= globe.centerY * 2 + 40
				)
					ok(visible.has(site), "culling dropped a visible building");
			}
			const item = visible.values().next().value;
			if (item) {
				sites.delete(item.tile);
				game.siteRevision++;
				ok(!Array.from(visibleSites(game, globe)).includes(item));
			}
		}
	}
});
