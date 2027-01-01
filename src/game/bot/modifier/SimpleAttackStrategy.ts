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
import {gameMap, gameMode} from "../../GameData";
import {territoryManager} from "../../TerritoryManager";
import {random} from "../../Random";
import {playerManager} from "../../player/PlayerManager";
import {actuallyHandleAttack} from "../../attack/AttackActionValidator";

//@module game

export class SimpleAttackStrategy implements BotStrategy {
	constructor(
		private readonly dropAttackChance: number,
		private readonly targetSmallChance: number,
		private readonly targetNonPlayerChance: number,
		private readonly densityChoiceChance: number,
	) {}

	execute(player: BotPlayer): boolean {
		const target = this.getTarget(player);
		if (target === null) return false;
		//TODO: Attack percentage should be configurable
		const power=(strategy?.settings.nations.length?[18,32,55]:[65,100,160])[strategy?.settings.difficulty??1];
		actuallyHandleAttack(player,target,power);
		return true;
	}

	/**
	 * @returns The target of this bot strategy, or null if no attack should be performed
	 */
	getTarget(player: BotPlayer): number | null {
		//TODO: Neighbor logic should probably be done using tile updates instead of every tick
		let targets: number[] = [];
		const neutral = territoryManager.OWNER_NONE;
		const preferNeutral = !strategy?.settings.nations.length && gameMode.canAttack(player.id, neutral);
		let found = false;
		const inspect = (neighbor: number) => {
			const owner = territoryManager.getOwner(neighbor);
			if (owner === neutral && preferNeutral) found = true;
			else if (owner !== player.id && !targets.includes(owner)) targets.push(owner);
		};
		for (const border of borderManager.getBorderTiles(player.id)) {
			gameMap.onNeighbors(border, inspect);
			if (found) return neutral;
		}
		targets = targets.filter(target => gameMode.canAttack(player.id, target));
		if (targets.length < 1) {
			return null;
		}

		//Always attack neutral territories if possible
		if(strategy?.settings.nations.length){
			const d=strategy.diplomacy;
			const mark=d.marks.get(player.id);
			const marked=mark&&territoryManager.getOwner(mark.tile);
			if(marked!==undefined&&targets.includes(marked)&&!d.fronts.has(player.id))return marked;
			if(!d.fronts.has(player.id)&&targets.includes(65535))return 65535;
			return d.choose(player.id,targets);
		}
		if (targets.includes(territoryManager.OWNER_NONE)) {
			return territoryManager.OWNER_NONE;
		}

		//Chance to not attack, might cause a boat to be spawned instead
		if (random.nextInt(100) < this.dropAttackChance) {
			return null;
		}

		//Prefer attacking players with 10% or less of the player's territories (also kinda to make the game map look less chaotic)
		if (random.nextInt(100) < this.targetSmallChance) {
			const smallTargets = targets.filter(target => playerManager.getPlayer(target).getTerritorySize() < player.getTerritorySize() * 0.1);
			if (smallTargets.length > 0) {
				targets = smallTargets;
			}
		}

		//Prefer attacking non-player territories
		if (random.nextInt(100) < this.targetNonPlayerChance) {
			const nonPlayerTargets = targets.filter(target => playerManager.isBot(target));
			if (nonPlayerTargets.length > 0) {
				targets = nonPlayerTargets;
			}
		}

		//Attack the player with the lowest density
		if (random.nextInt(100) < this.densityChoiceChance) {
			let lowestDensity = Infinity, lowestDensityTarget = null;
			for (const target of targets) {
				const player = playerManager.getPlayer(target);
				const density = player.getTroops() / player.getTerritorySize();
				if (density < lowestDensity) {
					lowestDensity = density;
					lowestDensityTarget = target;
				}
			}
			return lowestDensityTarget;
		}

		return targets[random.nextInt(targets.length)];
	}
}

registerBotStrategy(s => s.push(new SimpleAttackStrategy(5 + random.nextInt(10), random.nextInt(100), random.nextInt(100), random.nextInt(20))));