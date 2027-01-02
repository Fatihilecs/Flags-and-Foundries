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
import type {Player} from "../player/Player";
import {playerManager} from "../player/PlayerManager";

import {AttackExecutor} from "./AttackExecutor";
import {gameMap} from "../GameData";

class AttackActionHandler {
	private attacks: AttackExecutor[] = [];
	private playerIndex: Map<number, AttackExecutor>[] = [];
	private unclaimedIndex: (AttackExecutor | null)[] = [];
	private playerAttackList: AttackExecutor[][] = [];
	private targetAttackList: AttackExecutor[][] = [];
	private unclaimedAttackList: AttackExecutor[] = [];
	amountCache: Uint8Array;

	init(maxPlayers: number): void {
		this.attacks = [];
		this.unclaimedAttackList=[];
		// A small subset of country pairs have an attack in flight.
		this.playerIndex = Array.from({length: maxPlayers}, () => new Map());
		this.playerAttackList = new Array(maxPlayers).fill(null).map(() => []);
		this.targetAttackList = new Array(maxPlayers).fill(null).map(() => []);
		this.unclaimedIndex = [];
		this.amountCache = new Uint8Array(gameMap.width * gameMap.height);
	}

	/**
	 * Schedule an attack on an unclaimed territory.
	 * @param player The player that is attacking.
	 * @param troops The amount of troops that are attacking.
	 * @param borderTiles The tiles from which the attack is executed, or null to use the player's border tiles.
	 */
	attackUnclaimed(player: Player, troops: number, borderTiles: Set<number> | null = null): void {
		if (troops > 0) strategy?.feedback?.advance(player.id);
		const parent = this.unclaimedIndex[player.id];
		if (parent) {
			parent.modifyTroops(troops);
			return;
		}

		this.addUnclaimed(player, troops, borderTiles);
	}

	/**
	 * Schedule an attack on a player.
	 * @param player The player that is attacking.
	 * @param target The player that is being attacked.
	 * @param troops The amount of troops that are attacking.
	 * @param borderTiles The tiles from which the attack is executed, or null to use the player's border tiles.
	 */
	attackPlayer(player: Player, target: Player, troops: number, borderTiles: Set<number> | null = null): void {
		if(strategy?.diplomacy.allied(player.id,target.id)){player.addTroops(troops);return;}
		strategy?.diplomacy.hostile(player.id,target.id);
		if (troops > 0) strategy?.feedback?.advance(player.id, target.id);
		const parent = this.getAttack(player, target);
		if (parent) {
			parent.modifyTroops(troops);
			return;
		}

		const opposite = this.getAttack(target, player);
		if (opposite) {
			if (opposite.oppose(troops)) return;
			this.removeAttack(opposite);
			troops -= opposite.getTroops();
		}

		this.addAttack(player, target, troops, borderTiles);
	}

	/**
	 * Get the attack executor for the given players.
	 * @param player The player that is attacking.
	 * @param target The player that is being attacked.
	 * @returns The attack executor for the given players.
	 * @private
	 */
	private getAttack(player: Player, target: Player): AttackExecutor | null {
		return this.playerIndex[player.id].get(target.id) ?? null;
	}

	/**
	 * Add an unclaimed attack to the list of ongoing attacks.
	 * @param player The player that is attacking.
	 * @param troops The amount of troops that are attacking.
	 * @param borderTiles The tiles from which the attack is executed, or null to use the player's border tiles.
	 * @private
	 */
	private addUnclaimed(player: Player, troops: number, borderTiles: Set<number> | null = null): void {
		const attack = new AttackExecutor(player, null, troops, borderTiles);
		this.attacks.push(attack);
		this.unclaimedIndex[player.id] = attack;
		this.playerAttackList[player.id].push(attack);
		this.unclaimedAttackList.push(attack);
	}

	/**
	 * Add an attack to the list of ongoing attacks.
	 * @param player The player that is attacking.
	 * @param target The player that is being attacked.
	 * @param troops The amount of troops that are attacking.
	 * @param borderTiles The tiles from which the attack is executed, or null to use the player's border tiles.
	 * @private
	 */
	private addAttack(player: Player, target: Player, troops: number, borderTiles: Set<number> | null = null): void {
		const attack = new AttackExecutor(player, target, troops, borderTiles);
		this.attacks.push(attack);
		this.playerIndex[player.id].set(target.id, attack);
		this.playerAttackList[player.id].push(attack);
		this.targetAttackList[target.id].push(attack);
	}

	/**
	 * Remove an attack from the list of ongoing attacks.
	 * @param attack The attack to remove.
	 * @private
	 */
	private removeAttack(attack: AttackExecutor): void {
		this.attacks.splice(this.attacks.indexOf(attack), 1);
		this.playerAttackList[attack.player.id].splice(this.playerAttackList[attack.player.id].indexOf(attack), 1);
		if (attack.target) {
			this.playerIndex[attack.player.id].delete(attack.target.id);
			this.targetAttackList[attack.target.id].splice(this.targetAttackList[attack.target.id].indexOf(attack), 1);
		} else {
			this.unclaimedIndex[attack.player.id] = null;
			this.unclaimedAttackList.splice(this.unclaimedAttackList.indexOf(attack), 1);
		}
	}

	snapshot() {
		return {cache:this.amountCache, attacks:this.attacks.map(a => a.snapshot())};
	}

	restore(data: ReturnType<AttackActionHandler["snapshot"]>) {
		const empty = new Set<number>();
		for (const {player, target, state} of data.attacks) {
			const owner = playerManager.getPlayer(player);
			if (target === undefined) this.addUnclaimed(owner,state.troops,empty);
			else this.addAttack(owner,playerManager.getPlayer(target),state.troops,empty);
			Object.assign(this.attacks[this.attacks.length-1],state);
		}
		this.amountCache.set(data.cache);
	}

	damage(id:number,ratio:number) {
		for(const a of this.playerAttackList[id])a.modifyTroops(-Math.ceil(a.getTroops()*ratio));
	}

	tick(): void {
		for (const attack of [...this.attacks]) {
			if (attack.tick()) {
				continue;
			}
			playerManager.getPlayer(attack.player.id).addTroops(attack.getTroops());
			this.removeAttack(attack);
		}
	}

	/**
	 * Handle a tile being added to a player.
	 * @param tile The tile that was added.
	 * @param player The player that the tile was added to.
	 */
	handleTerritoryAdd(tile: number, player: number): void {
		for (let i = 0; i < this.playerAttackList[player].length; i++) {
			this.playerAttackList[player][i].handlePlayerTileAdd(tile);
		}

		for (let i = 0; i < this.targetAttackList[player].length; i++) {
			this.targetAttackList[player][i].handleTargetTileAdd(tile);
		}
	}

	clear(): void {
		this.attacks = [];
		this.playerIndex = [];
		this.playerAttackList = [];
		this.targetAttackList = [];
		this.unclaimedIndex = [];
		this.unclaimedAttackList = [];
		this.amountCache = new Uint8Array(0);
	}
}

export const attackActionHandler = new AttackActionHandler();
