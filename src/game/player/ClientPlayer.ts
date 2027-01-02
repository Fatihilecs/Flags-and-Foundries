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
import type {HSLColor} from "../../util/HSLColor";
import {Player} from "./Player";
import {areaCalculator} from "../../map/area/AreaCalculator";
import {territoryManager} from "../TerritoryManager";
import {gameMap} from "../GameData";

export let areaIndex: Uint16Array;

export class ClientPlayer extends Player {
	constructor(id: number, name: string, baseColor: HSLColor) {
		super(id, name, baseColor);

		areaIndex = new Uint16Array(areaCalculator.preprocessMap());
	}

	override addTile(tile: number) {
		super.addTile(tile);

		gameMap.onSeaNeighbors(tile, neighbor => {
			if (territoryManager.isWater(neighbor)) {
				areaIndex[areaCalculator.areaIndex[neighbor]]++;
			}
		});
	}

	override removeTile(tile: number) {
		super.removeTile(tile);

		gameMap.onSeaNeighbors(tile, neighbor => {
			if (territoryManager.isWater(neighbor)) {
				areaIndex[areaCalculator.areaIndex[neighbor]]--;
			}
		});
	}
}

/**
 * Check if a player has territory neighboring a specific area.
 * This is used to determine whether an area needs to be checked for potential attacks or boat placements.
 * @param area The area to check
 */
export function hasTerritoryNear(area: number): boolean {
	return areaIndex[area] > 0;
}