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
// Headless, deterministic simulation comparison. No render loop or network.
import {readFileSync, writeFileSync, mkdirSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {GameMap} from "../src/map/GameMap";
import {decodeMap} from "../src/map/codec/MapCodec";
import {applyPreparedMap, preparedPath} from "../src/map/PreparedMap";
import {GameMode} from "../src/game/mode/GameMode";
import {startGame, quitGame} from "../src/game/Game";
import {gameTicker} from "../src/game/GameTicker";
import {spawnManager} from "../src/game/player/SpawnManager";
import {strategy} from "../src/game/strategy/Strategy";
import {defaults} from "../src/game/strategy/Match";
import {playerNameRenderingManager} from "../src/renderer/manager/PlayerNameRenderingManager";
import "../src/game/bot/modifier/BoatAttackStrategy";
import "../src/game/bot/modifier/BotConstraints";
import "../src/game/bot/modifier/BotTrigger";
import "../src/game/bot/modifier/SimpleAttackStrategy";
import {mapBytes} from "./measurement-map";

const folder = process.argv[2];
const ticks = Number(process.argv[3] ?? 600);
if (!Number.isSafeInteger(ticks) || ticks < 1) throw new Error("Expected a positive count");
if (folder) mkdirSync(folder, {recursive: true});
const id = "zBgFOr";
const {tiles, types, width, height} = decodeMap(mapBytes(id));
const map = new GameMap(id, width, height, types);
for (let i = 0; i < tiles.length; i++) map.setTileId(i, tiles[i]);
applyPreparedMap(map, gunzipSync(readFileSync("resources/" + preparedPath(id))));
class Battle extends GameMode {
	getResult() {
		return null;
	}
}
const start = performance.now();
startGame(map, new Battle(), 130713, [{name: "Atlas"}], 0, true, {
	...defaults,
	bots: 499,
	nations: [],
	banned: [],
	gold: 400000,
});
spawnManager.finalizeSelection();
gameTicker.stop();
const g = strategy!;
for (const p of g.world.players) {
	const tile = g.world.border(p.id).values().next().value;
	if (tile !== undefined) g.order(p.id, p.id % 5 ? "city" : "factory", 0, tile);
}
const setup = performance.now() - start;
const times = [];
const states = [];
for (let i = 1; i <= ticks; i++) {
	const at = performance.now();
	// Advance the production clock explicitly, without a real-time interval.
	(gameTicker as unknown as {tick(): void}).tick();
	times.push(performance.now() - at);
	if (i % 100 === 0 || i === ticks) {
		states.push({
			tick: i,
			players: g.world.players.map((p) => [
				p.getTroops(),
				p.getTerritorySize(),
				p.gold,
				"waterTiles" in p ? p.waterTiles : null,
			]),
			boats: g.world.boats().map((b) => [b.id, b.hp, b.getX(), b.getY()]),
			sites: Array.from(g.sites.values(), (s) => [s.tile, s.kind, s.owner, s.level]),
			trade: g.trades.map((l) => [l.owner, l.recipient, l.index, l.path.length]),
			fleet: g.fleet.map((f) => [f.id, f.hp, f.tile]),
			random: (g as unknown as {seed: number}).seed,
		});
	}
}
times.sort((a, b) => a - b);
const total = times.reduce((a, b) => a + b, 0);
console.log(
	JSON.stringify({
		ticks,
		setup,
		total,
		avg: total / ticks,
		p95: times[Math.floor(ticks * 0.95)],
		max: times[ticks - 1],
		players: g.world.players.length,
		owned: g.world.players.reduce((sum, p) => sum + p.getTerritorySize(), 0),
		sites: g.sites.size,
		trades: g.trades.length,
	}),
);
if (folder) {
	writeFileSync(folder + "/state.json", JSON.stringify(states));
	writeFileSync(folder + "/owners.bin", g.world.owners);
	writeFileSync(folder + "/depth.bin", playerNameRenderingManager.getNameDepth());
}
quitGame();
