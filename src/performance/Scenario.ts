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
import type {Strategy} from "../game/strategy/Strategy";
import {rules} from "../game/strategy/Balance";

export const duration = 60000;
export const stageLength = 12000;
export const scenarioSeed = 130713;

export type Destination = {x: number; y: number; zoom: number; size: number};

/** The script owns its RNG and synthetic unit IDs. Combat, captures, missiles,
 * economic decisions and casualties all go through the live simulation. */
export class Scenario {
	private sequence = scenarioSeed;
	private serial = -1;
	private readonly front: number;
	private readonly ocean: number;
	private readonly locations: number[];
	deployed = 0;
	launched = 0;

	constructor(private readonly game: Strategy) {
		const g = game;
		this.locations = g.world.players.map(p => g.world.border(p.id).values().next().value ?? -1);
		this.front = this.closest(g.at(1487, 348));
		this.ocean = g.at(1040, 422);
		for (const [id, tile] of this.locations.entries()) {
			if (tile < 0) continue;
			// A real build order exercises construction, labels and the 3D layer.
			g.order(id, id % 5 ? "city" : "factory", 0, tile);
		}
	}

	private random(n: number) {
		this.sequence = (Math.imul(this.sequence, 1664525) + 1013904223) >>> 0;
		return Math.floor(this.sequence / 4294967296 * n);
	}

	private closest(target: number) {
		let best = Infinity, tile = target;
		for (const p of this.locations) {
			if (p < 0 || this.game.world.owners[p] >= this.locations.length) continue;
			const d = this.game.dist(p, target);
			if (d < best) {
				best = d;
				tile = p;
			}
		}
		return tile;
	}

	private destination(tile: number, zoom: number): Destination {
		return {x: this.game.x(tile) + .5, y: this.game.y(tile) + .5, zoom, size: 20};
	}

	private navy(count: number) {
		const g = this.game;
		const owners = g.world.players.filter(p => p.isAlive());
		if (!owners.length) return;
		// Short, all-water patrols avoid benchmarking the route finder at
		// precisely the same instant as the fleet appears.
		for (let i = 0, tries = 0; i < count && tries < count * 12; tries++) {
			const x = g.x(this.ocean) + this.random(160) - 80;
			const y = g.y(this.ocean) + this.random(104) - 52;
			const dir = i % 2 ? -1 : 1;
			const leg: number[] = [];
			for (let j = 0; j < 40; j++) {
				const tile = g.at(x + j * dir, y);
				if (!g.world.water(tile)) break;
				leg.push(tile);
			}
			if (leg.length < 40) continue;
			const route = leg.concat(leg.slice(1, -1).reverse());
			const path = Array.from({length: 840}, (_, j) => route[j % route.length]);
			const owner = owners[i % owners.length].id;
			g.fleet.push({id: this.serial--, owner, tile: leg[0], center: leg[0],
				hp: rules.health, path, index: 0, next: 0});
			i++;
			this.deployed++;
		}
	}

	private salvo(count: number) {
		const g = this.game;
		const owners = g.world.players.filter(p => p.isAlive());
		if (owners.length < 2) return;
		for (let i = 0; i < count; i++) {
			const target = i === 0 ? this.front : g.at(g.x(this.front) + this.random(300) - 150, g.y(this.front) + this.random(180) - 90);
			const to = this.closest(target);
			const victim = g.world.owners[to];
			const attacker = owners.find(p => p.id !== victim && this.locations[p.id] >= 0);
			if (!attacker) continue;
			g.missiles.push({from: this.locations[attacker.id], to, owner: attacker.id, victim, group: this.serial--,
				start: g.now, end: g.now + 45 + i * 4, kind: "atom", head: false});
			this.launched++;
		}
	}

	stage(index: number) {
		if (index === 0) return this.destination(this.front, 3);
		if (index === 1) {
			this.navy(180);
			return this.destination(this.ocean, 6);
		}
		if (index === 2) {
			this.salvo(12);
			return this.destination(this.front, 4);
		}
		if (index === 3) return this.destination(this.closest(this.game.at(1370, 302)), 26);
		this.navy(120);
		this.salvo(6);
		return undefined;
	}

	sweep(index: number) {
		if (index === 1) return this.destination(this.ocean, 9);
		if (index === 2) return this.destination(this.closest(this.game.at(1370, 302)), 22);
		return undefined;
	}
}
