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
import type {Player} from "../player/Player";
import {playerManager} from "../player/PlayerManager";
import {territoryManager} from "../TerritoryManager";
import {AttackActionPacket} from "../../network/protocol/packet/game/AttackActionPacket";
import {attackActionHandler} from "./AttackActionHandler";
import {packetRegistry, validatePacket} from "../../network/PacketManager";
import {gameMap, gameMode} from "../GameData";
import {borderManager} from "../BorderManager";

export function hasBorderWith(player: Player, target: number): boolean {
	for (const tile of borderManager.getBorderTiles(player.id)) {
		const x = tile % gameMap.width;
		const y = Math.floor(tile / gameMap.width);
		if (x > 0 && territoryManager.isOwner(tile - 1, target)) {
			return true;
		}
		if (x < gameMap.width - 1 && territoryManager.isOwner(tile + 1, target)) {
			return true;
		}
		if (y > 0 && territoryManager.isOwner(tile - gameMap.width, target)) {
			return true;
		}
		if (y < gameMap.height - 1 && territoryManager.isOwner(tile + gameMap.width, target)) {
			return true;
		}
	}
	return false;
}

validatePacket(AttackActionPacket, packet => {
	//TODO: This should be used by all attack related methods
	const realTarget = packet.attacker === packet.target ? territoryManager.OWNER_NONE : packet.target;
	return playerManager.validatePlayer(packet.attacker) && playerManager.validatePlayer(packet.target)
		&& gameMode.canAttack(packet.attacker, realTarget);
});

//TODO: clean this up, starting pixels should be calculated here and not in the handler itself
packetRegistry.handle(AttackActionPacket, function (): void {
	actuallyHandleAttack(playerManager.getPlayer(this.attacker), this.attacker === this.target ? territoryManager.OWNER_NONE : this.target, this.power);
});

/**
 * Actually handles the attack action.
 * @param attacker The player that is attacking
 * @param target The player that is being attacked
 * @param power The percentage of troops that are attacking
 */
export function actuallyHandleAttack(attacker: Player, target: number, power: number): void {
	if(!gameMode.canAttack(attacker.id,target))return;
	const troopCount = Math.floor(attacker.getTroops() * Math.min(1000, power) / 1000);
	attacker.removeTroops(troopCount);

	if (target === territoryManager.OWNER_NONE) {
		attackActionHandler.attackUnclaimed(attacker, troopCount);
		return;
	}
	attackActionHandler.attackPlayer(attacker, playerManager.getPlayer(target), troopCount);
}