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
import {boatManager} from "./BoatManager";
import {territoryManager} from "../TerritoryManager";
import {attackActionHandler} from "../attack/AttackActionHandler";
import {playerManager} from "../player/PlayerManager";
import {gameMap, gameMode} from "../GameData";
import {TerritoryTransaction} from "../transaction/TerritoryTransaction";

import {wrapsSea,seaDelta,seaX} from "../../map/SeaGeometry";
import {rules} from "../strategy/Balance";

import {strategy} from "../strategy/Strategy";
import {award} from "../strategy/Medals";
export class Boat {
	rescue = false;
	snapshot() {
		const {owner, ...state} = this;
		return {owner:owner.id, state};
	}

	static recover(owner: Player, state: ReturnType<Boat["snapshot"]>["state"]): Boat {
		return Object.assign(Object.create(Boat.prototype),state,{owner});
	}

	hp: number = rules.transportHealth;
	private readonly wrap = wrapsSea(gameMap);
	private dx(d:number) {return this.wrap ? seaDelta(d,gameMap.width) : d;}
	private readonly MAX_SPEED = 0.75;

	private readonly owner: Player;
	troops: number;
	returning=false;
	private home=-1;
	private path: number[] = [];
	private currentNode: number = 0;

	private x: number = 0;
	private y: number = 0;
	private nextX: number = 0;
	private nextY: number = 0;
	private speed: number = 0.2;
	private targetSpeed: number = 1;

	/**
	 * Creates a new boat with given starting and ending positions.
	 * @param owner The player that owns the boat.
	 * @param path The path to follow.
	 * @param troops The amount of troops the boat carries.
	 */
	constructor(owner: Player, path: number[], troops: number, readonly id=0) {
		this.owner = owner;
		this.path = path;
		if(territoryManager.isOwner(path[0],owner.id))this.home=path[0];
		else gameMap.onSeaNeighbors(path[0],n=>{if(territoryManager.isOwner(n,owner.id))this.home=n;});
		this.troops = troops;

		this.x = path[0] % gameMap.width + 0.5;
		this.y = Math.floor(path[0] / gameMap.width) + 0.5;
		this.updateWaypoint();
	}

	/**
	 * Moves the boat to the next waypoint.
	 */
	canReturn(){
		return this.home>=0&&territoryManager.isOwner(this.home,this.owner.id);
	}
	recall(){
		if(this.returning||!this.canReturn())return;
		this.returning=true;
		this.path=this.path.slice(0,this.currentNode).reverse();
		if(this.path[this.path.length-1]!==this.home)this.path.push(this.home);
		this.currentNode=-1;
		this.updateWaypoint();
	}
	move() {
		if(!this.owner.isAlive()||this.troops<=0){boatManager.unregisterBoat(this);return;}
		this.speed = Math.min(this.MAX_SPEED, this.speed + 0.005, this.targetSpeed + Math.sqrt(this.dx(this.nextX-this.x)**2 + (this.nextY - this.y) * (this.nextY - this.y)) / 200);

		let speed = this.speed;
		while (speed > 0) {
			speed = this.moveTowards(this.nextX, this.nextY, speed);
		}
	}

	/**
	 * Moves the boat towards the given position.
	 * @param x The x-coordinate to move towards.
	 * @param y The y-coordinate to move towards.
	 * @param speed The speed to move with.
	 * @returns The remaining speed.
	 * @private
	 */
	private moveTowards(x: number, y: number, speed: number): number {
		const dx = this.dx(x - this.x);
		const dy = y - this.y;
		const dist = Math.sqrt(dx * dx + dy * dy);
		if (dist === 0) {
			//TODO: how is this even possible?
			if (!this.updateWaypoint()) {
				return 0;
			}
			return speed;
		}

		if (dist <= speed) {
			this.x = x;
			this.y = y;
			if (!this.updateWaypoint()) {
				return 0;
			}
			return speed - dist;
		}

		this.x += dx / dist * speed;
		if (this.wrap) this.x = seaX(this.x,gameMap.width);
		this.y += dy / dist * speed;
		return 0;
	}

	/**
	 * Initialize the next waypoint.
	 * @returns True if the boat has more waypoints, false otherwise.
	 * @private
	 */
	private updateWaypoint(): boolean {
		if (++this.currentNode < this.path.length) {
			this.nextX = this.path[this.currentNode] % gameMap.width + 0.5;
			this.nextY = Math.floor(this.path[this.currentNode] / gameMap.width) + 0.5;
		} else {
			//TODO: find a way to nicely integrate this with the normal attack system (the first tile currently has no cost)
			const target = territoryManager.getOwner(this.path[--this.currentNode]);
			if(this.returning){
				if (this.canReturn()) {
					this.owner.addTroops(this.troops);
					if (this.rescue && this.troops > 0) award(strategy?.medals, this.owner.id, "rescue");
				}
			} else if (this.owner.isAlive() && gameMode.canAttack(this.owner.id, target)) {
				const transaction = new TerritoryTransaction(this.owner, playerManager.getPlayer(target));
				territoryManager.conquer(this.path[this.currentNode], this.owner.id, transaction);
				transaction.apply();

				if (target === territoryManager.OWNER_NONE) {
					attackActionHandler.attackUnclaimed(this.owner, this.troops, new Set([this.path[this.currentNode]]));
				} else {
					attackActionHandler.attackPlayer(this.owner, playerManager.getPlayer(target), this.troops, new Set([this.path[this.currentNode]]));
				}
			} else {
				playerManager.getPlayer(this.owner.id).addTroops(this.troops);
			}
			boatManager.unregisterBoat(this);
			return false;
		}

		this.targetSpeed = this.calculateSpeed(this.x, this.y, this.nextX, this.nextY, 0, 1);

		return true;
	}

	/**
	 * Calculates the target speed at the next waypoint.
	 * @param oldX The x-coordinate of the previous waypoint.
	 * @param oldY The y-coordinate of the previous waypoint.
	 * @param currentX The x-coordinate of the current waypoint.
	 * @param currentY The y-coordinate of the current waypoint.
	 * @param dist The distance to the current waypoint.
	 * @param offset The amount of waypoints to skip.
	 * @returns The target speed.
	 * @private
	 */
	private calculateSpeed(oldX: number, oldY: number, currentX: number, currentY: number, dist: number, offset: number): number {
		const next = this.getWaypoint(offset);
		if (next === -1) {
			return this.MAX_SPEED;
		}
		const nextX = next % gameMap.width + 0.5, nextY = Math.floor(next / gameMap.width) + 0.5;
		const a1 = this.dx(currentX - oldX), a2 = currentY - oldY, b1 = this.dx(currentX - nextX), b2 = currentY - nextY;
		const length=Math.sqrt((a1 ** 2 + a2 ** 2) * (b1 ** 2 + b2 ** 2));
		const angle=length?Math.acos(Math.max(-1,Math.min(1,(a1*b1+a2*b2)/length))):Math.PI;

		const distToNext = dist + Math.sqrt(b1*b1 + (nextY - currentY) * (nextY - currentY));

		if (distToNext < 100 * this.MAX_SPEED) {
			return Math.min(this.MAX_SPEED * Math.exp(1 - angle / Math.PI), (distToNext - dist) * 0.01 + this.calculateSpeed(currentX, currentY, nextX, nextY, distToNext, offset + 1));
		}
		return this.MAX_SPEED * Math.exp(1 - angle / Math.PI);
	}

	/**
	 * Returns the next waypoint in the path.
	 * @param offset The amount of waypoints to skip.
	 * @returns The next waypoint.
	 * @private
	 */
	private getWaypoint(offset: number): number {
		if (this.currentNode + offset >= this.path.length) {
			return -1;
		}
		return this.path[this.currentNode + offset];
	}

	/**
	 * @returns The x coordinate of the boat
	 */
	getX(): number {
		return this.x;
	}

	/**
	 * @returns The y coordinate of the boat
	 */
	getY(): number {
		return this.y;
	}

	/**
	 * @returns The next x coordinate of the boat
	 */
	getNextX(): number {
		return this.x + this.dx(this.nextX-this.x);
	}

	/**
	 * @returns The next y coordinate of the boat
	 */
	getNextY(): number {
		return this.nextY;
	}

	/**
	 * @returns The player that owns the boat
	 */
	getPlayer() {
		return this.owner;
	}
}