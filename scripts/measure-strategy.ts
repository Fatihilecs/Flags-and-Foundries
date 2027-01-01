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
import {Strategy, type World} from "../src/game/strategy/Strategy";
import {defaults} from "../src/game/strategy/Match";
import type {Player} from "../src/game/player/Player";
import type {Boat} from "../src/game/boat/Boat";
import {mkdirSync, writeFileSync} from "node:fs";

// Optional directory for cross-version state comparison, outside the timed loop.
const folder = process.argv[2];
if (folder) mkdirSync(folder, {recursive: true});

const w = 2560,
	h = 1280;
type TestState = {seed: number; batteries: Set<{owner: number; tile: number; slots: number[]}>};
const grid = new Uint16Array(w * h);
const border = new Set<number>();
function make(size: number, air: boolean) {
	let seed = 1345;
	const rand = (n: number) => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return Math.floor((n * seed) / 4294967296);
	};
	const players = Array.from({length: 500}, (_, id) => ({
		id,
		gold: 0,
		cityLevels: 0,
		isAlive: () => true,
		getTerritorySize: () => 500,
		getTroops: () => 300,
		removeTroops: () => {},
	})) as Player[];
	const boats: Boat[] = [];
	const world: World = {
		width: w,
		wrapSea: true,
		owners: grid,
		players,
		water: () => true,
		route: (a, b) => [a, b],
		boats: () => boats,
		sink: (b) => boats.splice(boats.indexOf(b), 1),
		clear: () => {},
		damage: () => {},
		bot: () => false,
		border: () => border,
	};
	const s = new Strategy(world, 8123, {...defaults, diplomacy: false});
	const sea = (x: number, y: number) => x + y * w;
	if (!air)
		for (let i = 0; i < size; i++) {
			const x = rand(w),
				y = rand(h);
			const path = Array.from({length: 360}, (_, j) => sea((x + j) % w, y));
			s.fleet.push({
				owner: i % 100,
				id: i + 1,
				tile: path[0],
				hp: 1000,
				index: 0,
				center: path[0],
				next: 0,
				path,
			});
			const p = players[(i + 7) % 100],
				tx = rand(w),
				ty = rand(h);
			boats.push({getPlayer: () => p, id: i, hp: 600, troops: 100, getX: () => tx, getY: () => ty} as Boat);
		}
	if (air) {
		for (let i = 0; i < size; i++)
			(s as unknown as TestState).batteries.add({owner: i % 100, tile: rand(w * h), slots: [0, 0]});
		for (let i = 0; i < 180; i++)
			s.missiles.push({
				owner: i % 100,
				victim: 0,
				kind: i % 3 ? "mirv" : "atom",
				head: i % 3 !== 0,
				group: Math.floor(i / 4),
				start: 0,
				end: 350,
				from: rand(w * h),
				to: rand(w * h),
			});
	}
	return {s, boats};
}
function run(size: number, air: boolean, write: boolean) {
	const {s, boats} = make(size, air),
		times: number[] = [];
	const state = [];
	for (let i = 0; i < 240; i++) {
		const start = performance.now();
		s.tick();
		times.push(performance.now() - start);
		if (write && i % 20 === 19)
			state.push([
				s.fleet.map((f) => [f.id, f.hp, f.tile, f.next]),
				boats.map((b) => [b.id, b.hp]),
				s.shots.slice(),
				s.missiles.length,
				s.interceptors.map((m) => [m.from, m.to, m.end, m.success]),
				(s as unknown as TestState).seed,
			]);
	}
	if (write && folder)
		writeFileSync(folder + "/" + (air ? "air" : "fleet") + size + ".json", JSON.stringify(state));
	return times;
}
for (const [size, air] of [
	[20, false],
	[360, false],
	[220, true],
] as const) {
	run(size, air, false);
	const samples: number[] = [];
	const totals = [];
	for (let i = 0; i < 5; i++) {
		const t = run(size, air, i === 0);
		samples.push(...t);
		totals.push(t.reduce((a, b) => a + b, 0));
	}
	const sort = (a: number, b: number) => a - b;
	samples.sort(sort);
	totals.sort(sort);
	console.log(
		JSON.stringify({
			work: air ? "air" : "naval",
			size,
			median240ms: totals[2],
			p50: samples[600],
			p95: samples[1140],
			p99: samples[1188],
			totals,
		}),
	);
}
