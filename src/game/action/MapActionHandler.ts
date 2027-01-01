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
import type {ClickEventListener} from "../../event/InteractionManager";
import {interactionManager} from "../../event/InteractionManager";
import {mapNavigationHandler} from "./MapNavigationHandler";
import {clientPlayer} from "../player/PlayerManager";
import {spawnManager} from "../player/SpawnManager";
import {boatManager} from "../boat/BoatManager";
import {territoryManager} from "../TerritoryManager";
import {hasBorderWith} from "../attack/AttackActionValidator";
import {isLocalGame, isPlaying, gameMode} from "../GameData";
import {sendPacket, submitGameAction} from "../../network/NetworkManager";
import {SpawnRequestPacket} from "../../network/protocol/packet/game/SpawnRequestPacket";
import {gameInitRegistry, gameStartRegistry} from "../Game";
import {gameTicker} from "../GameTicker";
import {AttackActionPacket} from "../../network/protocol/packet/game/AttackActionPacket";
import {findStartingPoint} from "../../map/area/BoatPathfinding";
import {BoatActionPacket} from "../../network/protocol/packet/game/BoatActionPacket";

/**
 * Default map click action handler.
 * Executes the selected action on the clicked tile.
 */
class MapActionHandler implements ClickEventListener {
	private action: (tile: number) => void;
	private power: number;
	private selectedTile = -1;
	foreign?: (tile:number)=>boolean;
	orders?: (tile:number,x:number,y:number)=>boolean;

	/**
	 * Set the action to execute on a tile click.
	 * @param action The action to execute.
	 */
	setAction(action: (tile: number) => void) {
		this.action = action;
	}

	/**
	 * Set the power to attack with
	 * @param power The power to attack with
	 */
	setPower(power: number) {
		this.power = power;
	}

	onClick(x:number,y:number): void {
		if(this.action===MapActionHandler.attackAction&&this.foreign?.(this.selectedTile))return;
		if(this.action===MapActionHandler.attackAction&&this.orders?.(this.selectedTile,x,y))return;
		if (this.selectedTile >= 0) this.action(this.selectedTile);
	}

	test(x: number, y: number, _element: EventTarget | null): boolean {
		this.selectedTile = isPlaying && !gameTicker.isPaused ? mapNavigationHandler.getIndex(x, y) : -1;
		return this.selectedTile >= 0;
	}

	/**
	 * Action causing the player spawn to be selected when clicking on unclaimed territory
	 */
	static spawnSelectAction(this: void, tile: number) {
		if (territoryManager.getOwner(tile) === territoryManager.OWNER_NONE - 1) return;
		if (!spawnManager.isValidSpawnPoint(tile)) return;
		if (!isLocalGame) {
			sendPacket(new SpawnRequestPacket(tile));
			return;
		}
		spawnManager.selectSpawnPoint(clientPlayer.id, tile);
		spawnManager.finalizeSelection();
	}

	/**
	 * Action starting an attack against the clicked player, if the player can't be reached, a boat is sent instead
	 */
	static attackAction(this: void, tile: number) {
		const owner=territoryManager.getOwner(tile);
		if(owner!==territoryManager.OWNER_NONE-1&&!gameMode.canAttack(clientPlayer.id,owner))return;
		if (owner!==territoryManager.OWNER_NONE-1&&hasBorderWith(clientPlayer, owner)) {
			submitGameAction(new AttackActionPacket(clientPlayer.id, territoryManager.getOwner(tile) === territoryManager.OWNER_NONE ? clientPlayer.id : territoryManager.getOwner(tile), mapActionHandler.power));
		} else {
			const coast = boatManager.findCoastNear(tile);
			if (coast === null || !gameMode.canAttack(clientPlayer.id,territoryManager.getOwner(coast))) return;
			const start = findStartingPoint(coast);
			if (start === null) return;
			submitGameAction(new BoatActionPacket(clientPlayer.id, start, coast, mapActionHandler.power));
		}
	}
}

export const mapActionHandler = new MapActionHandler();

interactionManager.click.register(mapActionHandler, -100);

gameInitRegistry.register(() => mapActionHandler.setAction(MapActionHandler.spawnSelectAction));
gameStartRegistry.register(() => mapActionHandler.setAction(MapActionHandler.attackAction));