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
import {deepStrictEqual, equal, ok} from "node:assert/strict";
import {quitGame} from "../src/game/Game";
import {gameMap, initGameData, isPlaying} from "../src/game/GameData";
import {gameTicker} from "../src/game/GameTicker";
import {GameMode} from "../src/game/mode/GameMode";
import {territoryManager} from "../src/game/TerritoryManager";
import {playerManager} from "../src/game/player/PlayerManager";
import type {Player} from "../src/game/player/Player";
import {strategy, setStrategy, type Strategy} from "../src/game/strategy/Strategy";
import {areaCalculator} from "../src/map/area/AreaCalculator";
import {GameMap} from "../src/map/GameMap";
import {areaSpan, encodeSea, installSea, readySea} from "../src/map/PreparedSea";
import {GameGLContext} from "../src/renderer/GameGLContext";

class Sandbox extends GameMode {
	getResult() {
		return null;
	}
}

test("navigation cache preserves graph identity, costs and route ordering, with safe fallback", () => {
	const bytes = new Uint8Array([3, 1, 4, 1, 5]);
	const fixture = () => {
		const map = new GameMap(
			"fixture",
			172,
			108,
			[false, true].map((conquerable) => ({
				name: conquerable ? "land" : "sea",
				colorBase: "water",
				colorVariant: 0,
				conquerable,
				navigable: !conquerable,
				expansionTime: 50,
				expansionCost: 50,
			})),
		);
		map.distanceMap.fill(-1);
		// Jagged coast and narrow water passages in a partial block.
		for (let i = 0; i < 103; ++i) {
			const tile = 42 + (i % 5) + i * map.width;
			map.distanceMap[tile] = map.tiles[tile] = 1;
		}
		initGameData(map, new Sandbox(), true);
		territoryManager.reset();
		return map;
	};
	try {
		const original = fixture();
		const areas = areaCalculator.preprocessMap();
		ok(areas > 3);
		const raw = encodeSea(original, bytes, areaSpan, areaCalculator);
		const other = fixture();
		equal(installSea(other, bytes, raw.slice(0, -4), areaSpan), false);
		equal(installSea(other, bytes, raw, areaSpan + 1), false);
		equal(installSea(other, bytes.slice(1), raw, areaSpan), false);
		const corrupt = raw.slice();
		new Uint32Array(corrupt.buffer)[8 + other.tiles.length / 2] = 0xffffffff;
		equal(installSea(other, bytes, corrupt, areaSpan), false);
		equal(readySea(other), undefined);
		equal(areaCalculator.preprocessMap(), areas);
		deepStrictEqual(encodeSea(other, bytes, areaSpan, areaCalculator), raw);
		equal(installSea(other, bytes, raw, areaSpan), true);
		equal(readySea(original), undefined);
		equal(areaCalculator.preprocessMap(), areas);
		equal(areaCalculator.nodeIndex, readySea(other)?.nodeIndex);
		deepStrictEqual(encodeSea(other, bytes, areaSpan, areaCalculator), raw);
		const nodes = new Set(areaCalculator.nodeIndex.flat());
		for (const node of nodes) for (const edge of node.edges) ok(nodes.has(edge.node));
	} finally {
		quitGame();
	}
	equal(isPlaying, false);
	equal(strategy, undefined);
	equal(gameTicker.isRunning, false);
	equal(areaCalculator.isLoaded, false);
	equal(areaCalculator.areaIndex.length, 0);
	equal(territoryManager.tileOwners.length, 0);
	equal(gameMap.tiles.length, 0);
});

test("nation scheduling matches a full ordered bot scan at every difficulty across restarts", () => {
	const calls: number[] = [];
	const match = {settings: {nations: [{}], difficulty: 0}, now: 0};
	try {
		setStrategy(match as unknown as Strategy);
		for (const count of [500, 58]) {
			playerManager.clear();
			const active: number[] = [];
			for (let id = 1; id < count; id++) {
				if (id % 17) active.push(id);
				playerManager.registerPlayer(
					{
						id,
						isAlive: () => !!(id % 17),
						income: () => {},
						tick: () => calls.push(id),
					} as unknown as Player,
					true,
				);
			}
			for (const [difficulty, interval] of [330, 235, 140].entries()) {
				match.settings.difficulty = difficulty;
				for (let now = 0; now <= 1300; now++) {
					calls.length = 0;
					match.now = now;
					playerManager.tick();
					deepStrictEqual(
						calls,
						now < 600 ? [] : active.filter((id) => (now + 7 * id) % interval === 0),
					);
				}
			}
			match.settings.nations.length = 0;
			calls.length = 0;
			playerManager.tick();
			deepStrictEqual(calls, active);
			match.settings.nations.push({});
		}
	} finally {
		playerManager.clear();
		setStrategy();
	}
});

test("uniform cache is local to each program and still uploads mutable arrays", () => {
	const calls: number[][] = [];
	const context = new GameGLContext({
		canvas: {width: 800, height: 400},
		getExtension: () => null,
		getUniformLocation: () => ({}),
		uniform2f: (_: unknown, x: number, y: number) => calls.push([x, y]),
		uniform2fv: (_: unknown, data: Float32Array) => calls.push([...data]),
	} as unknown as WebGL2RenderingContext);
	const program = {} as WebGLProgram;
	const first = context.loadUniforms(program, "center");
	first.set2f("center", 1, 2);
	context.loadUniforms(program, "center").set2f("center", 1, 2);
	const array = new Float32Array([2, 3]);
	first.set2fv("center", array);
	array[1] = 4;
	first.set2fv("center", array);
	first.set2f("center", 1, 2);
	first.set2f("center", 1, 2);
	context.loadUniforms({} as WebGLProgram, "center").set2f("center", 1, 2);
	deepStrictEqual(calls, [
		[1, 2],
		[2, 3],
		[2, 4],
		[1, 2],
		[1, 2],
	]);
});
