import {strategy} from "../../strategy/Strategy";
import {type BotPlayer, type BotStrategy, registerBotStrategy} from "../BotPlayer";
import {borderManager} from "../../BorderManager";
import {random} from "../../Random";
import {gameMap, gameMode} from "../../GameData";
import {territoryManager} from "../../TerritoryManager";
import {boatManager} from "../../boat/BoatManager";

//@module game

export class BoatAttackStrategy implements BotStrategy {
	execute(player: BotPlayer): boolean {
		if (player.waterTiles === 0) return false;
		if(strategy?.diplomacy.fronts.has(player.id)||strategy?.settings.banned.includes("transport"))return false;
		if (random.nextInt(100) >= (strategy?.settings.nations.length&&strategy.diplomacy.trait[player.id]===4?85:30)) return false;

		const borderTiles = Array.from(borderManager.getBorderTiles(player.id)); //TODO: Check the performance hit this causes
		if (!borderTiles.length) return false;
		let startTile = borderTiles[random.nextInt(borderTiles.length)];
		if(strategy?.settings.nations.length && strategy.diplomacy.trait[player.id]===4){
			const shore=borderTiles.find(t=>gameMap.boatTargets.has(t));
			if(shore!==undefined)startTile=shore;
		}
		const targets = gameMap.boatTargets.get(startTile);
		if (!targets?.length) return false;
		const target = targets[random.nextInt(targets.length)];
		if (!gameMode.canAttack(player.id, territoryManager.getOwner(target.tile))) return false;
		const owner=territoryManager.getOwner(target.tile);
		if(strategy?.settings.nations.length&&owner!==65535&&strategy.diplomacy.choose(player.id,[owner])===null)return false;
		boatManager.addBoatInternal(player, target.path, 100);
		return true;
	}
}

registerBotStrategy(s => s.push(new BoatAttackStrategy()));