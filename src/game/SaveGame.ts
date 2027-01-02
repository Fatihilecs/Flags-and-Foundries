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
import {matchSeed, startGame} from "./Game";
import {gameMap, isLocalGame, isPlaying} from "./GameData";
import {gameTicker} from "./GameTicker";
import {random} from "./Random";
import {strategy} from "./strategy/Strategy";
import {validateMatch} from "./strategy/Match";
import {territoryManager} from "./TerritoryManager";
import {borderManager} from "./BorderManager";
import {playerManager} from "./player/PlayerManager";
import {areaIndex} from "./player/ClientPlayer";
import {BotPlayer} from "./bot/BotPlayer";
import {boatManager} from "./boat/BoatManager";
import {attackActionHandler} from "./attack/AttackActionHandler";
import {playerNameRenderingManager as names} from "../renderer/manager/PlayerNameRenderingManager";
import type {GameMode} from "./mode/GameMode";
import type {GameMap} from "../map/GameMap";

// Pass directly to IndexedDB.put in the same turn. One structured clone preserves
// shared references (e.g. a delivery's destination is the site in the site map).
export function captureMatch() {
	if (!strategy || !isPlaying || !isLocalGame || !gameTicker.isRunning) throw Error("No local match");
	return {
		version: 1,
		map: gameMap.id,
		width: gameMap.width,
		height: gameMap.height,
		seed: matchSeed,
		random: random.seed,
		tick: gameTicker.getTickCount(),
		settings: strategy.settings,
		players: playerManager.getPlayers().map((p) => ({
			stats: p.snapshot(),
			bot: p instanceof BotPlayer ? p.botSnapshot() : null,
		})),
		owners: territoryManager.tileOwners,
		coast: areaIndex,
		borders: borderManager.snapshot(),
		boats: boatManager.snapshot(),
		attacks: attackActionHandler.snapshot(),
		simulation: strategy.snapshot(),
		depth: names.getNameDepth(),
		labels: names.playerData.map(({index, nameX, nameY, size, queue}) => ({
			index,
			nameX,
			nameY,
			size,
			heap: queue.snapshot(),
		})),
	};
}
export type SavedMatch = ReturnType<typeof captureMatch>;

export function restoreMatch(map: GameMap, mode: GameMode, data: SavedMatch) {
	const size = map.tiles.length;
	const n = data.players.length;
	if (
		isPlaying ||
		data.version !== 1 ||
		data.map !== map.id ||
		data.width !== map.width ||
		data.height !== map.height ||
		data.owners.length !== size ||
		data.borders.grades.length !== size ||
		data.depth.length !== size ||
		data.attacks.cache.length !== size ||
		n !== data.labels.length ||
		n !== data.borders.borders.length ||
		!Number.isSafeInteger(data.tick) ||
		data.tick < 0 ||
		validateMatch(data.settings) ||
		n < 2 ||
		n > 500
	)
		throw Error("Incompatible save");
	startGame(map, mode, data.seed, [{name: data.players[0].stats.name}], 0, true, data.settings, () => {
		if (!strategy || playerManager.getPlayers().length !== n || areaIndex.length !== data.coast.length)
			throw Error("Map changed");
		territoryManager.tileOwners.set(data.owners);
		areaIndex.set(data.coast);
		borderManager.restore(data.borders);
		data.players.forEach(({stats, bot}, i) => {
			const p = playerManager.getPlayer(i);
			Object.assign(p, stats);
			if (bot && p instanceof BotPlayer) p.restoreBot(bot);
		});
		names.getNameDepth().set(data.depth);
		data.labels.forEach(({heap, ...position}, i) => {
			const label = names.playerData[i];
			Object.assign(label, position);
			label.queue.restore(heap);
		});
		boatManager.restore(data.boats);
		attackActionHandler.restore(data.attacks);
		strategy.restore(data.simulation);
		random.seed = data.random;
		return data.tick;
	});
}
