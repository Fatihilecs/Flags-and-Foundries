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
import {newRecord} from "./strategy/Medals";
import {commands} from "./strategy/Diplomacy";
import {defaults,validateMatch,type Match} from "./strategy/Match";
import {wrapsSea} from "../map/SeaGeometry";
import {Strategy,setStrategy,strategy} from "./strategy/Strategy";
import {actions} from "./strategy/Balance";
import {boatManager} from "./boat/BoatManager";
import {TerritoryTransaction} from "./transaction/TerritoryTransaction";
import {areaCalculator} from "../map/area/AreaCalculator";
import {calculateSeaRoute} from "../map/area/BoatPathfinding";
import {StrategyPacket} from "../network/protocol/packet/game/StrategyPacket";
import {validatePacket,packetRegistry} from "../network/PacketManager";
import type {GameMap} from "../map/GameMap";
import type {GameMode} from "./mode/GameMode";
import type {GameResult} from "./result/GameResult";
import {territoryManager} from "./TerritoryManager";
import {playerManager} from "./player/PlayerManager";
import {Player} from "./player/Player";
import {spawnManager} from "./player/SpawnManager";
import {random} from "./Random";
import {attackActionHandler} from "./attack/AttackActionHandler";
import {HSLColor} from "../util/HSLColor";
import {initGameData, resetGameData} from "./GameData";
import {ClientPlayer} from "./player/ClientPlayer";
import {EventHandlerRegistry} from "../event/EventHandlerRegistry";
import {borderManager} from "./BorderManager";
import {gameTicker} from "./GameTicker";

/**
 * Start a new game with the given map.
 * @param map The map to start the game with
 * @param mode The game mode to use
 * @param seed The seed for the random number generator
 * @param players The players in the game
 * @param clientId The id of the local player
 * @param isLocal Whether the game is a local game
 */
export function startGame(map: GameMap, mode: GameMode, seed: number, players: { name: string }[], clientId: number, isLocal: boolean, settings:Match=defaults, restore?: () => number) {
	if(!isLocal)settings=defaults;
	const error=validateMatch(settings,players.length);
	if(error)throw new Error(error);
	const nations=settings.nations;
	gameTicker.reset();
	boatManager.reset();
	setStrategy();
	random.reset(seed);
	matchSeed = seed;
	initGameData(map, mode, isLocal);
	gameLoadRegistry.broadcast();
	territoryManager.reset();
	const maxPlayers = nations.length || spawnManager.init(Math.min(500,players.length+settings.bots));
	spawnManager.isSelecting=true;
	borderManager.reset(maxPlayers);
	attackActionHandler.init(maxPlayers);
	playerManager.init(players.map((p, i) => new (i === clientId ? ClientPlayer : Player)(i, p.name, HSLColor.fromRGB(0, 200, 200))), clientId, maxPlayers, seed, nations);

	setStrategy(new Strategy({
		width:map.width,wrapSea:wrapsSea(map),owners:territoryManager.tileOwners,players:playerManager.getPlayers(),
		mountain:t=>map.getTile(t).colorBase==="mountain",
		surrender:(owner,winner,cells)=>{
			const tx=new TerritoryTransaction(playerManager.getPlayer(winner),playerManager.getPlayer(owner));
			for(const tile of cells)if(territoryManager.isOwner(tile,owner))territoryManager.conquer(tile,winner,tx);
			tx.apply();
		},
		water:t=>map.getDistance(t)<0,route:calculateSeaRoute,
		boats:()=>boatManager.getBoats(),sink:b=>boatManager.unregisterBoat(b),
		bot:id=>playerManager.isBot(id),border:id=>borderManager.getBorderTiles(id),
		clear:(id,tiles)=>{
			const tx=new TerritoryTransaction(null,playerManager.getPlayer(id));
			for(const t of tiles)territoryManager.clear(t,tx);
			tx.apply();
		},
		damage:(id,ratio)=>{
			attackActionHandler.damage(id,ratio);
			for(const b of boatManager.getBoats())if(b.getPlayer().id===id)b.troops=Math.floor(b.troops*(1-ratio));
		}
	},seed,{...settings}));
	if (isLocal && strategy) strategy.medals = newRecord(clientId, !restore);
	for(const p of playerManager.getPlayers()){
		const nation=nations[p.id];
		if (!playerManager.isBot(p.id)) p.leader=p.name;
		if(nation){
			p.name=nation.name;
			p.flag=nation.code;
		}
		p.gold=settings.gold;
		p.startTroops(settings.troops);
	}
	gameTicker.speed=settings.speed;
	// The runner and the browser import modules in different orders.
	gameTicker.simulate=()=>{
		playerManager.tick();
		attackActionHandler.tick();
		boatManager.tick();
		strategy?.tick();
	};
	gameInitRegistry.broadcast();
	if (restore) {
		const tick = restore();
		spawnManager.isSelecting = false;
		actuallyStartGame(tick);
	} else if(!nations.length)playerManager.randomizeSpawnPoints();
	else {
		for(const [id,nation] of nations.entries()){
			const tx=new TerritoryTransaction(playerManager.getPlayer(id),null);
			for(let i=0;i<nation.runs.length;i+=2)
				for(let t=nation.runs[i];t<=nation.runs[i+1];t++)
					if(territoryManager.getOwner(t)===65535)territoryManager.conquer(t,id,tx);
			tx.apply();
		}
		spawnManager.isSelecting=false;
		actuallyStartGame();
	}
}

/**
 * Starts the playable part of the game, normally called by spawn selector.
 */
export let matchSeed = 0;

export function actuallyStartGame(tick = 0) {
	gameTicker.start(tick);
	gameStartRegistry.broadcast();
	gameResumeRegistry.broadcast();
}

/**
 * Pauses the game, this should also block (most) interactions with the game.
 */
export function pauseGame() {
	gameTicker.pause();
	gamePauseRegistry.broadcast();
}

/**
 * Resumes the game after it was paused.
 */
export function resumeGame() {
	gameResumeRegistry.broadcast();
	gameTicker.resume();
}

/**
 * Quit the game, this should stop all game relevant tasks
 */
export function quitGame() {
	gameQuitRegistry.broadcast();
	gameTicker.reset();
	gameTicker.simulate=()=>{};
	boatManager.reset();
	setStrategy();
	gamePauseRegistry.broadcast();
	resetGameData();
	attackActionHandler.clear();
	spawnManager.clear();
	borderManager.clear();
	areaCalculator.clear();
	playerManager.clear();
	territoryManager.tileOwners = new Uint16Array(0);
}

/**
 * Call-order of these events:
 * 1. gameLoad - after maps are loaded, most methods won't work at this point
 * 2. gameInit - after initializing game data such as players
 * 3. gameStart - after players selected their spawns, before the first tick is processed (also fires a gameResume)
 * 4. gameResult - after the game finished (also fires a gamePause), this might be called again after the game is resumed
 * 5. gameQuit - before the client leaves the game
 *
 * gamePause and gameResume are called whenever the ticker is paused or resumed.
 * If {@link GameTicker.isPaused} is false this event was fired along gameInit or gameResult.
 */
export const gameLoadRegistry = new EventHandlerRegistry<[]>();
export const gameInitRegistry = new EventHandlerRegistry<[]>();
export const gameStartRegistry = new EventHandlerRegistry<[]>();
export const gamePauseRegistry = new EventHandlerRegistry<[]>();
export const gameResumeRegistry = new EventHandlerRegistry<[]>();
export const gameResultRegistry = new EventHandlerRegistry<[GameResult]>();
export const gameQuitRegistry = new EventHandlerRegistry<[]>();

validatePacket(StrategyPacket,p=>gameTicker.isRunning&&!gameTicker.isPaused&&(p.order===14 ?
	strategy?.diplomacy.check(p.player,p.target,commands[p.source],p.quoted)===true :
	!!actions[p.order]&&strategy?.check(p.player,actions[p.order],p.source,p.target,p.quoted)===""));
packetRegistry.handle(StrategyPacket,function(){
	if(this.order===14){strategy?.diplomacy.act(this.player,this.target,commands[this.source],this.quoted);return;}
	strategy?.order(this.player,actions[this.order],this.source,this.target,this.quoted);
});