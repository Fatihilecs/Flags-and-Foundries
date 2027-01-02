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
import {rules} from "../strategy/Balance";
import type {Player} from "../player/Player";
import {territoryManager} from "../TerritoryManager";
import {bordersTile} from "../../util/MathUtil";
import {random} from "../Random";
import {attackActionHandler} from "./AttackActionHandler";
import {gameMap} from "../GameData";
import {TerritoryTransaction} from "../transaction/TerritoryTransaction";
import {borderManager} from "../BorderManager";

/**
 * This is the max amount of ticks it can take to conquer a tile.
 * It can be calculated as follows:
 * 1. The maximum speed factor is 2 / 0.325
 * 2. The maximum tile expansion time is 255
 * 3. Initial border expansion can take 0.12 times the base delay before defense modifiers.
 */
const MAX_ATTACK_SCHEDULE = Math.ceil(255 * 0.12 * (2 / 0.325) * Math.max(rules.delay, rules.fallout)) + 1;

//TODO: Replace per-player data structures with proper transaction handling (this would allow handling tiles out of player order)
export class AttackExecutor {
	private readonly transaction: TerritoryTransaction;
	readonly player: Player;
	readonly target: Player | null;
	private troops: number;
	private readonly tileQueue: number[][];
	private queueSlot: number = 0;
	private scheduledTiles: number = 0;
	private speedFactor: number;

	/**
	 * Create a new attack executor.
	 * @param player The player that is attacking.
	 * @param target The player that is being attacked, or null if the target is unclaimed territory.
	 * @param troops The amount of troops that are attacking.
	 * @param borderTiles The tiles from which the attack is executed, or null to use the player's border tiles.
	 */
	constructor(player: Player, target: Player | null, troops: number, borderTiles: Set<number> | null = null) {
		this.transaction = new TerritoryTransaction(player, target);
		this.player = player;
		this.target = target;
		this.troops = troops;
		this.tileQueue = [];
		this.orderTiles(borderTiles);
		this.speedFactor = this.calculateSpeedFactor();
	}

	/**
	 * Modify the amount of troops in the attack.
	 * @param amount The amount to modify the troops by.
	 */
	modifyTroops(amount: number): void {
		this.troops += amount;
	}

	/**
	 * Oppose an attack on the player.
	 * @param troopCount The amount of troops that are opposing the attack.
	 * @returns Whether the attack is still ongoing.
	 */
	oppose(troopCount: number): boolean {
		if (this.troops > troopCount) {
			this.troops -= troopCount;
			return true;
		}
		return false;
	}

	/**
	 * Get the amount of troops in the attack.
	 * The troop count decreases as the attack progresses.
	 * @returns The amount of troops in the attack.
	 */
	getTroops(): number {
		return Math.max(0, Math.floor(this.troops));
	}

	/**
	 * Tick the attack executor.
	 * @returns Whether the attack is still ongoing.
	 */
	tick(): boolean {
		if(this.target&&strategy?.diplomacy.allied(this.player.id,this.target.id))return false;
		if(!this.player.isAlive()||this.troops<=0)return false;
		const attackCost = this.calculateAttackCost();
		const defenseCost = Math.ceil((1 + attackCost) / 1.7);
		this.speedFactor = this.calculateSpeedFactor();

		const currentSlot = this.tileQueue[this.queueSlot % MAX_ATTACK_SCHEDULE]??[];
		let conquered = 0;
		while (this.troops >= attackCost && currentSlot.length > 1) {
			this.queueSlot = currentSlot.pop() ?? 0;
			const tile = currentSlot.pop() ?? 0;
			this.scheduledTiles--;
			if (!territoryManager.isOwner(tile, this.target ? this.target.id : territoryManager.OWNER_NONE)) continue;
			if (!bordersTile(tile, this.player.id)) continue;
			const multiplier=(strategy?.fortified(tile)?rules.loss:strategy?.fallout.has(tile)?rules.fallout:1)*(strategy?.supply.isWeak(tile)?.55:1);
			const cost=(attackCost+gameMap.tileExpansionCosts[tile]/50)*multiplier;
			if(multiplier>1 && cost>this.troops){this.troops=0;break;}
			if(this.target)strategy?.supply.hit(this.player.id,this.target.id,tile,cost);
			territoryManager.conquer(tile, this.player.id, this.transaction);

			this.troops -= cost;
			conquered++;
		}

		this.transaction.apply();

		if (this.target) this.target.removeTroops(conquered * defenseCost);

		if (this.scheduledTiles <= 0 || this.troops < attackCost) return false;

		this.queueSlot = Math.floor(this.queueSlot + 1);
		return true;
	}

	/**
	 * Handle the addition of a tile to the player's territory.
	 * Called when a new tile is added to the player's territory (including by this attack).
	 * @param tile The tile that was added.
	 */
	handlePlayerTileAdd(tile: number) {
		// Reuse the attack's visitor for every captured tile. Preserve the
		// left/right/up/down order since each scheduled tile consumes RNG.
		this.expansionTime = gameMap.tileExpansionTimes[tile];
		gameMap.onNeighbors(tile, this.scheduleNeighbor);
	}

	snapshot() {
		const {troops, tileQueue, queueSlot, scheduledTiles, speedFactor, expansionTime} = this;
		return {player:this.player.id, target:this.target?.id, state:{troops, tileQueue, queueSlot, scheduledTiles, speedFactor, expansionTime}};
	}

	private expansionTime = 0;
	private readonly scheduleNeighbor = (neighbor: number) => {
		if (territoryManager.isOwner(neighbor, this.target ? this.target.id : territoryManager.OWNER_NONE)) {
			const delay = this.queueSlot + this.expansionTime * (0.025 + random.next() * 0.06) * this.speedFactor * this.delay(neighbor);
			(this.tileQueue[Math.floor(delay) % MAX_ATTACK_SCHEDULE] ??= []).push(neighbor, delay);
			this.scheduledTiles++;
		}
	};

	/**
	 * Handle the addition of a tile to the target's territory.
	 * Called when a new tile is added to the target's territory.
	 * @param tile The tile that was added.
	 */
	handleTargetTileAdd(tile: number) {
		if (bordersTile(tile, this.player.id)) {
			const delay = this.queueSlot + gameMap.tileExpansionTimes[tile] * (0.025 + random.next() * 0.06) * this.speedFactor*this.delay(tile);
			(this.tileQueue[Math.floor(delay)%MAX_ATTACK_SCHEDULE]??=[]).push(tile,delay);
			this.scheduledTiles++;
		}
	}

	/**
	 * Build the initial tile queue.
	 * @param borderTiles The tiles to calculate initial tile queue from, or null to use the player's border tiles.
	 * @private
	 */
	private orderTiles(borderTiles: Set<number> | null = null): void {
		const tileOwners = territoryManager.tileOwners;
		const target = this.target ? this.target.id : territoryManager.OWNER_NONE;

		const result = [];
		const amountCache = attackActionHandler.amountCache;
		for (const tile of borderTiles ?? borderManager.getBorderTiles(this.player.id)) {
			const x = tile % gameMap.width;
			const y = Math.floor(tile / gameMap.width);
			if (x > 0 && tileOwners[tile - 1] === target) {
				if (!amountCache[tile - 1]) result.push(tile - 1);
				amountCache[tile - 1]++;
			}
			if (x < gameMap.width - 1 && tileOwners[tile + 1] === target) {
				if (!amountCache[tile + 1]) result.push(tile + 1);
				amountCache[tile + 1]++;
			}
			if (y > 0 && tileOwners[tile - gameMap.width] === target) {
				if (!amountCache[tile - gameMap.width]) result.push(tile - gameMap.width);
				amountCache[tile - gameMap.width]++;
			}
			if (y < gameMap.height - 1 && tileOwners[tile + gameMap.width] === target) {
				if (!amountCache[tile + gameMap.width]) result.push(tile + gameMap.width);
				amountCache[tile + gameMap.width]++;
			}
		}

		const speedFactor = this.calculateSpeedFactor();
		for (const tile of result) {
			const delay = gameMap.tileExpansionTimes[tile] * (0.08 - 0.02 * amountCache[tile] + random.next() * 0.06) * speedFactor*this.delay(tile);
			amountCache[tile] = 0;
			(this.tileQueue[Math.floor(delay)%MAX_ATTACK_SCHEDULE]??=[]).push(tile,delay);
			this.scheduledTiles++;
		}
	}

	/**
	 * Calculate the speed factor of the attack.
	 * The speed factor is a value between that determines how fast the attack progresses, higher values mean faster attacks.
	 * @returns The speed factor of the attack.
	 * @private
	 */
	private delay(tile:number){
		return strategy?.fortified(tile)?rules.delay:strategy?.fallout.has(tile)?rules.fallout:1;
	}

	private calculateSpeedFactor(): number {
		if (!this.target) return 1;
		return 2 / (0.325 + Math.log(1 + Math.min(50, this.player.getTerritorySize() * this.player.getTroops() / Math.max(1, this.target.getTerritorySize()) / Math.max(1, this.target.getTroops()))));
	}

	/**
	 * Calculate the cost of attacking the target.
	 * The cost is the amount of troops that are required to conquer a single pixel of the target's territory.
	 * This does not include the base cost of conquering a tile.
	 * @returns The cost of attacking the target.
	 * @private
	 */
	private calculateAttackCost() {
		if (!this.target) return 0;
		return Math.floor(this.target.getTroops() / Math.max(1, this.target.getTerritorySize()) * 2);
	}
}