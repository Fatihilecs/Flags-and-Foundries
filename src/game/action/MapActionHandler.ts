import type {ClickEventListener} from "../../event/InteractionManager";
import {interactionManager} from "../../event/InteractionManager";
import {mapNavigationHandler} from "./MapNavigationHandler";
import {clientPlayer} from "../player/PlayerManager";
import {spawnManager} from "../player/SpawnManager";
import {boatManager} from "../boat/BoatManager";
import {territoryManager} from "../TerritoryManager";
import {hasBorderWith} from "../attack/AttackActionValidator";
import {isLocalGame, isPlaying, gameMode} from "../GameData";
import {sendPacket, submitGameAction} from "../../network/NetworkManager";
import {SpawnRequestPacket} from "../../network/protocol/packet/game/SpawnRequestPacket";
import {gameInitRegistry, gameStartRegistry} from "../Game";
import {gameTicker} from "../GameTicker";
import {AttackActionPacket} from "../../network/protocol/packet/game/AttackActionPacket";
import {findStartingPoint} from "../../map/area/BoatPathfinding";
import {BoatActionPacket} from "../../network/protocol/packet/game/BoatActionPacket";

/**
 * Default map click action handler.
 * Executes the selected action on the clicked tile.
 */
class MapActionHandler implements ClickEventListener {
	private action: (tile: number) => void;
	private power: number;
	private selectedTile = -1;
	foreign?: (tile:number)=>boolean;
	orders?: (tile:number,x:number,y:number)=>boolean;

	/**
	 * Set the action to execute on a tile click.
	 * @param action The action to execute.
	 */
	setAction(action: (tile: number) => void) {
		this.action = action;
	}

	/**
	 * Set the power to attack with
	 * @param power The power to attack with
	 */
	setPower(power: number) {
		this.power = power;
	}

	onClick(x:number,y:number): void {
		if(this.action===MapActionHandler.attackAction&&this.foreign?.(this.selectedTile))return;
		if(this.action===MapActionHandler.attackAction&&this.orders?.(this.selectedTile,x,y))return;
		if (this.selectedTile >= 0) this.action(this.selectedTile);
	}

	test(x: number, y: number, _element: EventTarget | null): boolean {
		this.selectedTile = isPlaying && !gameTicker.isPaused ? mapNavigationHandler.getIndex(x, y) : -1;
		return this.selectedTile >= 0;
	}

	/**
	 * Action causing the player spawn to be selected when clicking on unclaimed territory
	 */
	static spawnSelectAction(this: void, tile: number) {
		if (territoryManager.getOwner(tile) === territoryManager.OWNER_NONE - 1) return;
		if (!spawnManager.isValidSpawnPoint(tile)) return;
		if (!isLocalGame) {
			sendPacket(new SpawnRequestPacket(tile));
			return;
		}
		spawnManager.selectSpawnPoint(clientPlayer.id, tile);
		spawnManager.finalizeSelection();
	}

	/**
	 * Action starting an attack against the clicked player, if the player can't be reached, a boat is sent instead
	 */
	static attackAction(this: void, tile: number) {
		const owner=territoryManager.getOwner(tile);
		if(owner!==territoryManager.OWNER_NONE-1&&!gameMode.canAttack(clientPlayer.id,owner))return;
		if (owner!==territoryManager.OWNER_NONE-1&&hasBorderWith(clientPlayer, owner)) {
			submitGameAction(new AttackActionPacket(clientPlayer.id, territoryManager.getOwner(tile) === territoryManager.OWNER_NONE ? clientPlayer.id : territoryManager.getOwner(tile), mapActionHandler.power));
		} else {
			const coast = boatManager.findCoastNear(tile);
			if (coast === null || !gameMode.canAttack(clientPlayer.id,territoryManager.getOwner(coast))) return;
			const start = findStartingPoint(coast);
			if (start === null) return;
			submitGameAction(new BoatActionPacket(clientPlayer.id, start, coast, mapActionHandler.power));
		}
	}
}

export const mapActionHandler = new MapActionHandler();

interactionManager.click.register(mapActionHandler, -100);

gameInitRegistry.register(() => mapActionHandler.setAction(MapActionHandler.spawnSelectAction));
gameStartRegistry.register(() => mapActionHandler.setAction(MapActionHandler.attackAction));