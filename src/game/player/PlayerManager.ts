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
import {botNames} from "../bot/BotNames";
import type {Nation} from "../strategy/Match";
import type {Player} from "./Player";
import {strategy} from "../strategy/Strategy";
import {BotPlayer, nationIntervals} from "../bot/BotPlayer";
import {spawnManager} from "./SpawnManager";
import {gameTicker} from "../GameTicker";

class PlayerManager {
	private humanCount: number;
	private players: Player[];
	private bots: BotPlayer[];
	private schedule: BotPlayer[][] = [];

	clear() {
		this.players = [];
		this.bots = [];
		this.schedule = [];
	}

	/**
	 * Initializes the player manager with the given players.
	 * @param humans human players, one for local games, multiple for online games.
	 * @param clientId Player ID of the client player (the player that is controlled this client).
	 * @param maxPlayers The maximum number of players.
	 */
	init(humans: Player[], clientId: number, maxPlayers: number, seed = 0, nations: Nation[] = []): void {
		this.players = [];
		this.bots = [];
		this.schedule = [];

		this.humanCount = humans.length;
		clientPlayer = humans[clientId];
		for (const player of humans) {
			this.registerPlayer(player, false);
		}

		const names = botNames(seed,humans.map(player => player.name));
		for (let i = humans.length; i < maxPlayers; i++) {
			const bot = new BotPlayer(i,nations[i]?.name ?? names.country());
			bot.leader = names.leader(nations[i]?.code ?? "");
			this.registerPlayer(bot,true);
		}
	}

	randomizeSpawnPoints(): void {
		this.bots.forEach(bot => spawnManager.randomSpawnPoint(bot));
	}

	/**
	 * Register a player.
	 * @param player The player to register.
	 * @param isBot Whether the player is a bot.
	 */
	registerPlayer(player: Player, isBot: boolean): void {
		this.players.push(player);
		if (isBot) {
			this.bots.push(player as BotPlayer);
		}
	}

	/**
	 * Get the player with the given ID.
	 * @param id The ID of the player.
	 */
	getPlayer(id: number): Player {
		return this.players[id];
	}

	/**
	 * Get all players.
	 */
	getPlayers(): Player[] {
		return this.players;
	}

	/**
	 * Check if the player with the given ID is a bot.
	 * @param player The ID of the player.
	 * @returns Whether the player is a bot.
	 */
	isBot(player: number): boolean {
		return player >= this.humanCount;
	}

	// Nation AI acts at a fixed offset per ID. Keep the original player
	// order within each tick so decisions consume exactly the same RNG.
	tick(): void {
		let due = this.bots;
		if (strategy?.settings.nations.length) {
			const period = nationIntervals[strategy.settings.difficulty];
			if (this.schedule.length !== period) {
				this.schedule = Array.from({length: period}, () => []);
				for (const bot of this.bots) this.schedule[(period - bot.id * 7 % period) % period].push(bot);
			}
			due = strategy.now < 600 ? [] : this.schedule[strategy.now % period];
		}
		for (const bot of due) if (bot.isAlive()) bot.tick();
		if (gameTicker.getTickCount() % 10 === 0) {
			this.players.forEach(player => player.isAlive() && player.income());
		}
	}

	/**
	 * Validate a player id.
	 * @param player The player to validate
	 * @returns Whether the player is valid
	 */
	validatePlayer(player: number) {
		return this.players[player] && this.players[player].isAlive();
	}
}

export const playerManager = new PlayerManager();
export let clientPlayer: Player;
