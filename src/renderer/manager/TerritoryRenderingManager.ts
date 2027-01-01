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
import {TileUpdates} from "./TileUpdates";
import type {GameTheme} from "../GameTheme";
import {territoryManager} from "../../game/TerritoryManager";
import {gameMap, isPlaying} from "../../game/GameData";
import {territoryRenderer} from "../layer/TerritoryRenderer";
import {borderManager} from "../../game/BorderManager";

/**
 * When a player claims a tile, three types of updates are required:
 * 1. The tile can become a border tile of the player's territory.
 * 2. The tile can become an inner tile of the player's territory.
 * 3. A neighboring tile can become a border tile of the player's territory.
 */
export class TerritoryRenderingManager extends TileUpdates {

	/**
	 * Clear the tiles at the given indices.
	 * @param tiles the tiles to clear
	 */
	clearTiles(tiles: number[] | Set<number>): void {
		for (const tile of tiles) {
			this.push(tile, territoryManager.OWNER_NONE);
		}
	}

	/**
	 * Paint a tile.
	 * @param tiles the tiles to paint
	 * @param player the player to paint the tiles for
	 * @internal
	 */
	paintTiles(tiles: number[], player: number): void {
		for (const tile of tiles) {
			this.push(tile, player);
		}
	}

	/**
	 * Paint a border tile.
	 * @param tiles the tiles to paint
	 * @param player the player to paint the tiles for
	 * @internal
	 */
	paintBorderTiles(tiles: number[], player: number): void {
		for (const tile of tiles) {
			this.push(tile, 65536 + player);
		}
	}

	/**
	 * Force a repaint of the territory layer.
	 */
	forceRepaint(theme: GameTheme): void {
		if (!isPlaying) return;
		territoryRenderer.updatePalette(theme);
		for (let i = 0; i < gameMap.width * gameMap.height; i++) {
			const owner = territoryManager.getOwner(i);
			if (owner !== territoryManager.OWNER_NONE && owner !== territoryManager.OWNER_NONE - 1) {
				this.push(i, borderManager.getBorderTiles(owner).has(i) ? 65536 + owner : owner);
			}
		}
	}
}