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
import {strategy as match} from "../strategy/Strategy";
import {Player} from "../player/Player";
import {HSLColor} from "../../util/HSLColor";
import {PriorityList} from "../../util/PriorityList";
import {territoryManager} from "../TerritoryManager";
import {gameMap} from "../GameData";

export const nationIntervals = [330, 235, 140] as const;

export class BotPlayer extends Player {
	protected readonly triggers: BotTrigger[] = [];
	protected readonly constraints: BotConstraints[] = [];
	protected readonly strategy: BotStrategy[] = [];
	//TODO: remove
	waterTiles = 0;

	constructor(id: number, name: string) {
		super(id, name, HSLColor.fromRGB((id*73+37)%256, (id*151+19)%256, (id*43+123)%256));
		triggers.forEach(closure => closure(this.triggers, this));
		constraints.forEach(closure => closure(this.constraints, this));
		strategies.forEach(closure => closure(this.strategy, this));
	}

	tick(): void {
		if(match?.settings.nations.length){
			const interval=nationIntervals[match.settings.difficulty];
			if(match.now<600||(match.now+this.id*7)%interval!==0)return;
			const navy=match.diplomacy.trait[this.id]===4&&!match.diplomacy.fronts.has(this.id);
			if (navy) {
				for (let i = this.strategy.length - 1; i >= 0; i--) if (this.strategy[i].execute(this)) break;
			} else this.strategy.some(s=>s.execute(this));
			return;
		}
		if(match?.settings.difficulty===0&&match.now%2)return;
		if (!this.triggers.some(trigger => trigger.trigger())) return;
		if (!this.constraints.every(constraint => constraint.allowAttack())) return;
		this.strategy.some(strategy => strategy.execute(this));
	}

	private readonly countWater = (neighbor: number) => {
		if (territoryManager.isWater(neighbor)) this.waterTiles++;
	};
	private readonly removeWater = (neighbor: number) => {
		if (territoryManager.isWater(neighbor)) this.waterTiles--;
	};

	botSnapshot() {
		return {waterTiles:this.waterTiles, triggers:this.triggers, constraints:this.constraints};
	}

	restoreBot(state: ReturnType<BotPlayer["botSnapshot"]>) {
		this.waterTiles = state.waterTiles;
		state.triggers.forEach((v,i) => Object.assign(this.triggers[i],v));
		state.constraints.forEach((v,i) => Object.assign(this.constraints[i],v));
	}

	override addTile(tile: number) {
		super.addTile(tile);
		gameMap.onNeighbors(tile, this.countWater);
	}

	override removeTile(tile: number) {
		super.removeTile(tile);
		gameMap.onNeighbors(tile, this.removeWater);
	}
}

const triggers = new PriorityList<(triggers: BotTrigger[], player: BotPlayer) => void>();
const constraints = new PriorityList<(constraints: BotConstraints[], player: BotPlayer) => void>();
const strategies = new PriorityList<(strategies: BotStrategy[], player: BotPlayer) => void>();

/**
 * Register a bot trigger.
 * Mutate the trigger array to add or remove triggers.
 * @param closure Called when bot triggers are processed
 * @param priority The priority to use
 */
export function registerBotTrigger(closure: (triggers: BotTrigger[], player: BotPlayer) => void, priority: number = 0): void {
	triggers.add(closure, priority);
}

/**
 * Register a bot constraint.
 * Mutate the constraint array to add or remove triggers.
 * @param closure Called when bot constraints are processed
 * @param priority The priority to use
 */
export function registerBotConstraint(closure: (constraints: BotConstraints[], player: BotPlayer) => void, priority: number = 0): void {
	constraints.add(closure, priority);
}

/**
 * Register a bot strategy.
 * Mutate the strategy array to add or remove strategies.
 * @param closure Called when bot strategies are processed
 * @param priority The priority to use
 */
export function registerBotStrategy(closure: (strategies: BotStrategy[], player: BotPlayer) => void, priority: number = 0): void {
	strategies.add(closure, priority);
}

export interface BotTrigger {
	/**
	 * @returns Whether to trigger a bot action
	 */
	trigger(): boolean;
}

export interface BotConstraints {
	/**
	 * @returns Whether to allow the bot to attack
	 */
	allowAttack(): boolean;
}

export interface BotStrategy {
	/**
	 * @returns Whether the strategy was executed
	 */
	execute(player: BotPlayer): boolean;
}