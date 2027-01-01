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
import {strategy} from "../../strategy/Strategy";
import {type BotPlayer, type BotStrategy, registerBotStrategy} from "../BotPlayer";
import {borderManager} from "../../BorderManager";
import {random} from "../../Random";
import {gameMap, gameMode} from "../../GameData";
import {territoryManager} from "../../TerritoryManager";
import {boatManager} from "../../boat/BoatManager";

//@module game

export class BoatAttackStrategy implements BotStrategy {
	execute(player: BotPlayer): boolean {
		if (player.waterTiles === 0) return false;
		if(strategy?.diplomacy.fronts.has(player.id)||strategy?.settings.banned.includes("transport"))return false;
		if (random.nextInt(100) >= (strategy?.settings.nations.length&&strategy.diplomacy.trait[player.id]===4?85:30)) return false;

		const borderTiles = Array.from(borderManager.getBorderTiles(player.id)); //TODO: Check the performance hit this causes
		if (!borderTiles.length) return false;
		let startTile = borderTiles[random.nextInt(borderTiles.length)];
		if(strategy?.settings.nations.length && strategy.diplomacy.trait[player.id]===4){
			const shore=borderTiles.find(t=>gameMap.boatTargets.has(t));
			if(shore!==undefined)startTile=shore;
		}
		const targets = gameMap.boatTargets.get(startTile);
		if (!targets?.length) return false;
		const target = targets[random.nextInt(targets.length)];
		if (!gameMode.canAttack(player.id, territoryManager.getOwner(target.tile))) return false;
		const owner=territoryManager.getOwner(target.tile);
		if(strategy?.settings.nations.length&&owner!==65535&&strategy.diplomacy.choose(player.id,[owner])===null)return false;
		boatManager.addBoatInternal(player, target.path, 100);
		return true;
	}
}

registerBotStrategy(s => s.push(new BoatAttackStrategy()));