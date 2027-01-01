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
import type {Match} from "./strategy/Match";
import type {GameModeIds} from "../network/protocol/util/GameTypeIds";
import {mapFromId} from "../map/MapRegistry";
import {startGame} from "./Game";
import {EventHandlerRegistry} from "../event/EventHandlerRegistry";
import {gameModeFromId} from "./mode/GameModeRegistry";

/**
 * Start a new game with the given map.
 * @param map The map to start the game with
 * @param mode The game mode to use
 * @param seed The seed for the random number generator
 * @param players The players in the game
 * @param clientId The id of the local player
 * @param isLocal Whether the game is a local game
 */
export function tryStartGame(map: string, mode: GameModeIds, seed: number, players: { name: string }[], clientId: number, isLocal: boolean,settings?:Match) {
	mapFromId(map)
		.then(map => startGame(map, gameModeFromId(mode), seed, players, clientId, isLocal,settings))
		.catch(gameLoadFailRegistry.broadcast.bind(gameLoadFailRegistry));
}

export const gameLoadFailRegistry = new EventHandlerRegistry<[Error]>();