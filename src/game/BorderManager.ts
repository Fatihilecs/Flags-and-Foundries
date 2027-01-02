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
import {gameMap} from "./GameData";
import {territoryManager} from "./TerritoryManager";

class BorderManager {
	private tileGrades: Uint8Array;
	private borderTiles: Set<number>[];

	snapshot() {
		return {grades:this.tileGrades, borders:this.borderTiles};
	}

	restore(data: ReturnType<BorderManager["snapshot"]>) {
		this.tileGrades.set(data.grades);
		// Name anchors hold references to these sets.
		data.borders.forEach((tiles,id) => {
			const border = this.borderTiles[id];
			border.clear();
			for (const tile of tiles) border.add(tile);
		});
	}

	clear() {
		this.tileGrades = new Uint8Array(0);
		this.borderTiles = [];
	}

	/**
	 * Resets the border manager.
	 * Should only be called when a new game is started.
	 * @param playerCount The number of players in the game
	 * @internal
	 */
	reset(playerCount: number): void {
		this.tileGrades = new Uint8Array(gameMap.width * gameMap.height);
		this.borderTiles = new Array(playerCount).fill(null).map(() => new Set());
	}

	/**
	 * Checks for updated borders when claiming tiles.
	 * @param tiles The tiles that were claimed.
	 * @param attacker The player that claimed the tiles.
	 * @param defender The player that lost the tiles.
	 */
	transitionTiles(tiles: Set<number>, attacker: number, defender: number): BorderTransitionResult {
		const attackerBorder = this.borderTiles[attacker] || new Set();
		const defenderBorder = this.borderTiles[defender];
		const result: BorderTransitionResult = {territory: [], attacker: [], defender: []};
		let grade = 0;
		const visit = (neighbor: number) => {
			const owner = territoryManager.getOwner(neighbor);
			if (owner === defender) {
				//We don't need to fear handling conquered tiles here, as they should already have the attacker as owner
				if (this.tileGrades[neighbor]-- === 4) {
					defenderBorder.add(neighbor);
					result.defender.push(neighbor);
				}
			} else if (owner === attacker) {
				grade++;
				if (!tiles.has(neighbor) && ++this.tileGrades[neighbor] === 4) {
					attackerBorder.delete(neighbor);
					result.territory.push(neighbor);
				}
			}
		};
		for (const tile of tiles) {
			grade = 0;
			gameMap.onNeighbors(tile, visit);

			defenderBorder?.delete(tile);
			this.tileGrades[tile] = grade;
			if (grade < 4) {
				attackerBorder.add(tile);
				result.attacker.push(tile);
			} else {
				result.territory.push(tile);
			}
		}

		return result;
	}

	/**
	 * Gets the border tiles of a player.
	 * @param player The player to get the border tiles of
	 * @returns The border tiles of the player
	 */
	getBorderTiles(player: number): Set<number> {
		return this.borderTiles[player];
	}
}

export const borderManager = new BorderManager();
export type BorderTransitionResult = {
	territory: number[]; // Tiles that changed to attacker territory
	attacker: number[]; // Tiles that changed to attacker border
	defender: number[]; // Tiles that changed to defender border
};