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
import {Boat} from "../src/game/boat/Boat";
import {boatManager} from "../src/game/boat/BoatManager";
import {test} from "node:test";
import {deepStrictEqual, equal, ok, throws} from "node:assert/strict";
import {startGame, quitGame} from "../src/game/Game";
import {captureMatch, restoreMatch} from "../src/game/SaveGame";
import {GameMap} from "../src/map/GameMap";
import {GameMode} from "../src/game/mode/GameMode";
import {gameTicker} from "../src/game/GameTicker";
import {strategy} from "../src/game/strategy/Strategy";
import {defaults} from "../src/game/strategy/Match";
import {attackActionHandler} from "../src/game/attack/AttackActionHandler";
import {spawnManager} from "../src/game/player/SpawnManager";
import "../src/game/bot/modifier/BoatAttackStrategy";
import "../src/game/bot/modifier/BotConstraints";
import "../src/game/bot/modifier/BotTrigger";
import "../src/game/bot/modifier/SimpleAttackStrategy";

const mode = new (class extends GameMode {
	getResult() {
		return null;
	}
})();
function grid() {
	const map = new GameMap("test", 160, 120, [
		{
			name: "land",
			conquerable: true,
			navigable: false,
			colorBase: "land",
			colorVariant: 0,
			expansionTime: 50,
			expansionCost: 50,
		},
	]);
	for (let i = 0; i < map.tiles.length; i++) map.setTileId(i, 0);
	map.distanceMap.fill(1);
	return map;
}
function step(n: number) {
	for (let i = 0; i < n; i++) (gameTicker as unknown as {tick(): void}).tick();
}
for (const nations of [
	[],
	[
		{name: "One", code: "tr", runs: [200, 229]},
		{name: "Two", code: "es", runs: [17400, 17429]},
	],
]) {
	test("saved " + (nations.length ? "nation" : "random") + " match resumes deterministically", () => {
		try {
			startGame(grid(), mode, 172, [{name: "Atlas"}], 0, true, {
				...defaults,
				nations,
				bots: 9,
				gold: 500000,
				siege: true,
			});
			if (!nations.length) spawnManager.finalizeSelection();
			const g = strategy!;
			g.onSiteReady = () => {};
			boatManager.getBoats().push(new Boat(g.world.players[0],[0,159],20,1));
			const tile = Array.from(g.world.border(0))[0];
			g.order(0, "city", 0, tile);
			attackActionHandler.attackUnclaimed(g.world.players[0], 300);
			step(4);
			const saved = structuredClone(captureMatch());
			ok(saved.attacks.attacks.length);
			step(120);
			const future = structuredClone(captureMatch());
			quitGame();
			throws(() => restoreMatch(grid(), mode, {...saved, version: 99}));
			restoreMatch(grid(), mode, structuredClone(saved));
			equal(gameTicker.getTickCount(), 4);
			equal(boatManager.getBoats()[0].getPlayer(),strategy!.world.players[0]);
			deepStrictEqual(structuredClone(captureMatch()), saved);
			step(120);
			deepStrictEqual(structuredClone(captureMatch()), future);
		} finally {
			quitGame();
		}
	});
}

test("match medals survive saves and legacy saves start with unknown history", () => {
	try {
		startGame(grid(),mode,172,[{name:"Atlas"}],0,true,{...defaults,bots:9});
		spawnManager.finalizeSelection();
		step(4);
		const record = strategy!.medals!;
		record.earned.push("spark");
		record.factories = 1;
		record.reign = 350;
		const saved = structuredClone(captureMatch());
		quitGame();
		restoreMatch(grid(),mode,structuredClone(saved));
		deepStrictEqual(strategy!.medals,record);
		quitGame();
		delete saved.simulation.state.medals;
		restoreMatch(grid(),mode,saved);
		equal(strategy!.medals!.known,false);
		deepStrictEqual(strategy!.medals!.earned,[]);
	} finally {
		quitGame();
	}
});
