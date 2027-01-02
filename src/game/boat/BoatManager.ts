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
import {Boat} from "./Boat";
import {playerManager} from "../player/PlayerManager";
import {seaX,wrapsSea} from "../../map/SeaGeometry";
import {canLaunch,calculateBoatWaypoints} from "../../map/area/BoatPathfinding";
import {rules} from "../strategy/Balance";
import {BoatActionPacket} from "../../network/protocol/packet/game/BoatActionPacket";
import {packetRegistry, validatePacket} from "../../network/PacketManager";

import {gameMap} from "../GameData";
import {triggerDebugEvent} from "../../util/DebugData";
import {territoryManager} from "../TerritoryManager";

class BoatManager {
	private serial=0;
	snapshot() {
		return {serial:this.serial, boats:this.boats.map(b => b.snapshot())};
	}
	restore(data: ReturnType<BoatManager["snapshot"]>) {
		this.serial = data.serial;
		for (const {owner,state} of data.boats) this.boats.push(Boat.recover(playerManager.getPlayer(owner),state));
	}
	count(id:number){return this.boats.filter(b=>b.getPlayer().id===id).length;}
	private readonly boats: Boat[] = [];

	reset(this: void): void {
		boatManager.boats.length = 0;
		boatManager.serial=0;
	}

	/**
	 * Finds a tile bordering water near the given tile (5x5 area).
	 * @param tile The tile to find water near.
	 * @returns The coast tile or null if no coast was found.
	 */
	findCoastNear(tile: number): number | null {
		const x = tile % gameMap.width;
		const column = (dx:number)=>wrapsSea(gameMap) ? seaX(x+dx,gameMap.width) : x+dx;
		const y = Math.floor(tile / gameMap.width);

		for (let i = 0; i < 10; i++) {
			const sign = i % 2 === 0 ? -1 : 1;
			const ny = y + Math.ceil(i / 2) * sign;
			if (ny >= 0 && ny < gameMap.height) {
				for (let j = -Math.ceil(i / 2); j <= Math.floor(i / 2); j++) {
					const nx = column(j*sign);
					if (nx >= 0 && nx < gameMap.width && gameMap.isLanding(nx + ny * gameMap.width)) {
						return nx + ny * gameMap.width;
					}
				}
			}
			const nx = column((Math.floor(i / 2) + 1) * sign);
			if (nx >= 0 && nx < gameMap.width) {
				for (let j = -Math.floor(i / 2); j <= Math.ceil(i / 2); j++) {
					const ny = y + j * sign;
					if (ny >= 0 && ny < gameMap.height && gameMap.isLanding(nx + ny * gameMap.width)) {
						return nx + ny * gameMap.width;
					}
				}
			}
		}
		return null;
	}

	/**
	 * Adds a boat to the boat manager.
	 * @param owner The owner of the boat.
	 * @param start The starting position of the boat.
	 * @param end The ending position of the boat.
	 * @param power The percentage of the owner's troops to send.
	 */
	addBoat(owner: Player, start: number, end: number, power: number): void {
		const path = calculateBoatWaypoints(start, end);

		if ((path as (number | undefined)[]).includes(undefined)) {
			triggerDebugEvent("Boat pathfinding invalid", `boat-path-undefined-${owner.id}`,
				{name: "Map Id", type: "string", value: gameMap.id}, {name: "Start position", type: "number", value: start}, {name: "End position", type: "number", value: end});
		}

		if (path.length > 0) {
			this.addBoatInternal(owner, path, power);
		}
	}

	/**
	 * Adds a boat to the boat manager.
	 * @param owner The owner of the boat.
	 * @param path The path to follow.
	 * @param power The percentage of the owner's troops to send.
	 */
	addBoatInternal(owner: Player, path: number[], power: number): void {
		if(strategy?.settings.banned.includes("transport")||strategy?.diplomacy.allied(owner.id,territoryManager.getOwner(path[path.length-1])))return;
		if(!owner.isAlive()||this.count(owner.id)>=rules.transports||path.length<2||!(power>0))return;
		const troops = Math.floor(owner.getTroops() * Math.min(1000, power) / 1000);
		if(!troops)return;
		owner.removeTroops(troops);

		this.boats.push(new Boat(owner, path, troops,++this.serial));
		strategy?.feedback?.transport(owner.id, path[0]);
	}

	/**
	 * Removes a boat from the boat manager.
	 * @param boat The boat to remove.
	 */
	unregisterBoat(boat: Boat): void {
		const index = this.boats.indexOf(boat);
		if (index !== -1) {
			this.boats.splice(index, 1);
		}
	}

	tick(this: void): void {
		for (const boat of [...boatManager.boats]) {
			boat.move();
		}
	}

	/**
	 * @returns The boats that are currently active
	 */
	getBoats(): Boat[] {
		return this.boats;
	}
}

export const boatManager = new BoatManager();



validatePacket(BoatActionPacket, packet => {
	return !strategy?.settings.banned.includes("transport")&&!strategy?.diplomacy.allied(packet.player,territoryManager.getOwner(packet.end))&&playerManager.validatePlayer(packet.player)
		&& canLaunch(packet.start,packet.player) && gameMap.isLanding(packet.end)
		&& !territoryManager.isOwner(packet.end,packet.player) && packet.power>0 && packet.power<=1000
		&& boatManager.count(packet.player)<rules.transports;
});

packetRegistry.handle(BoatActionPacket, function (this: BoatActionPacket): void {
	boatManager.addBoat(playerManager.getPlayer(this.player), this.start, this.end, this.power);
});