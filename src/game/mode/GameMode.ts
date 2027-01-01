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
import {strategy} from "../strategy/Strategy";
import type {HSLColor} from "../../util/HSLColor";
import type {GameResult} from "../result/GameResult";
import {territoryManager} from "../TerritoryManager";
import type {Player} from "../player/Player";
import {spawnManager} from "../player/SpawnManager";

/**
 * All game mode-specific logic should be implemented in a subclass of this class.
 * If needed, add more methods to this class to implement the desired game mode.
 */
export abstract class GameMode {
	/**
	 * Returns whether a player can attack another player.
	 * @param attacker The player that wants to attack.
	 * @param target The player that is attacked.
	 * @returns true if the player can attack the target, false otherwise.
	 */
	canAttack(attacker: number, target: number): boolean {
		return !strategy?.diplomacy.allied(attacker,target) && attacker !== target && target !== territoryManager.OWNER_NONE - 1;
	}

	/**
	 * Processes the player color for this game mode.
	 * Note that the color will later be passed through the theme for further processing.
	 * @param _player The player id.
	 * @param color The player color.
	 * @returns The processed player color.
	 */
	processPlayerColor(_player: number, color: HSLColor): HSLColor {
		return color;
	}

	/**
	 * Returns the result of the game if it can be considered finished.
	 * @returns The result of the game or null if the game is still in progress
	 */
	abstract getResult(): GameResult | null;

	/**
	 * Returns whether a player should be kept alive,
	 * @param _player The player to check
	 */
	keepAlive(_player: Player) {
		return spawnManager.isSelecting;
	}
}