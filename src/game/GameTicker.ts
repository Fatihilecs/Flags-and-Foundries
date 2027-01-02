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
import {profiler} from "../performance/Profiler";
import type {GameTickPacket} from "../network/protocol/packet/game/GameTickPacket";
import {EventHandlerRegistry} from "../event/EventHandlerRegistry";
import {packetRegistry, doPacketValidation} from "../network/PacketManager";
import {isLocalGame} from "./GameData";
import {IllegalStateException} from "../util/Exceptions";

class GameTicker {
	speed=1;
	private readonly TICK_INTERVAL = 1000 / 20; // 50ms
	isRunning = false;
	isPaused = false;
	private ticker: ReturnType<typeof setInterval>;
	private tickCount=0;
	simulate=()=>{};
	reset(){this.stop();this.tickCount=0;this.dataPacketQueue.length=0;}
	private tickStart: number;
	private pauseStart: number;
	readonly dataPacketQueue: GameTickPacket[] = [];

	/**
	 * Registry for game tick listeners.
	 * Game tick listeners are called once per game tick allowing for game logic to be updated.
	 *
	 * Format: () => void
	 */
	registry: EventHandlerRegistry<[]> = new EventHandlerRegistry();

	/**
	 * Starts and resets the game ticker.
	 * Do not call this to implement a pause behavior.
	 * @internal Use {@link actuallyStartGame} instead
	 */
	start(tick = 0) {
		if (this.isRunning) {
			throw new Error("Game ticker is already running");
		}
		this.isRunning = true;
		this.tickCount = tick;
		this.tickStart = Date.now();
		this.ticker = setInterval(() => this.tick(), this.TICK_INTERVAL/this.speed);
	}

	/**
	 * Stops the game ticker.
	 * Do not call this to implement a pause behavior.
	 * @internal Use {@link quitGame} instead
	 */
	stop() {
		this.isPaused = false;
		this.isRunning = false;
		clearInterval(this.ticker);
	}

	/**
	 * Pauses the game ticker.
	 * @internal Use {@link pauseGame} instead
	 */
	pause() {
		this.isPaused = true;
		this.pauseStart = performance.now();
	}

	/**
	 * Resumes a paused game ticker.
	 * @internal Use {@link resumeGame} instead
	 */
	resume() {
		if (!this.isPaused) throw new IllegalStateException("Game is not paused");
		if (!this.isRunning) throw new IllegalStateException("Game is not running");
		this.isPaused = false;
		this.tickStart += performance.now() - this.pauseStart;
	}

	private tick() {
		if(this.isPaused)return;
		if (isLocalGame) {
			this.step();
			return;
		}

		if (this.dataPacketQueue.length > 3) { // This might happen if the page was in the background for a while
			const targetTick = (Math.ceil(this.tickCount / 10) + this.dataPacketQueue.length - 1) * 10;
			console.warn(`Game tick is behind by ${targetTick - this.tickCount} ticks`);
			for (let i = this.tickCount; i < targetTick; i++) this.actuallyDoTick();
		} else if ((this.tickCount + 1) * this.TICK_INTERVAL < Date.now() - this.tickStart) {
			this.actuallyDoTick();
		}

		this.actuallyDoTick();
	}

	private actuallyDoTick() {
		if(this.isPaused||!this.isRunning)return;
		if (this.tickCount % 10 === 0) {
			const packet = this.dataPacketQueue.shift();
			if (!packet) {
				this.tickStart = Date.now() - this.tickCount * this.TICK_INTERVAL; // Looks like we're a bit ahead
				return;
			}
			for (const action of packet.packets) {
				if (doPacketValidation(action)) {
					packetRegistry.getPacketHandler(action.id).call(action);
				}
			}
		}
		this.step();
	}

	private step() {
		const start = profiler.active ? performance.now() : 0;
		this.simulate();
		this.registry.broadcast();
		this.tickCount++;
		if (profiler.active) profiler.tick(start);
	}

	/**
	 * Gets the current tick count.
	 *
	 * Do not use this to calculate time differences.
	 * There is no guarantee that the ticker runs at a constant rate.
	 * @returns The current tick count.
	 */
	getTickCount(): number {
		return this.tickCount;
	}

	/**
	 * Gets the elapsed in-game-time in milliseconds.
	 * Note that this is not necessarily the same as the real-world time.
	 * @returns The elapsed in-game-time in milliseconds.
	 */
	getElapsedTime(): number {
		return this.tickCount * this.TICK_INTERVAL;
	}

	/**
	 * Adds a game tick packet to the queue.
	 * @param gameTickPacket The game tick packet to add.
	 */
	addPacket(gameTickPacket: GameTickPacket) {
		this.tickStart = Date.now() - (Math.ceil(this.tickCount / 10) + gameTicker.dataPacketQueue.length) * 10 * this.TICK_INTERVAL;
		this.dataPacketQueue.push(gameTickPacket);
	}
}

export const gameTicker = new GameTicker();