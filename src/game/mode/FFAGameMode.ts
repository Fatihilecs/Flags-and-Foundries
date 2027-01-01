import {strategy} from "../strategy/Strategy";
import {GameMode} from "./GameMode";
import {winner} from "../strategy/Balance";
import {playerManager} from "../player/PlayerManager";
import {FFAGameResult} from "../result/FFAGameResult";
import {registerGameMode} from "./GameModeRegistry";
import {GameModeIds} from "../../network/protocol/util/GameTypeIds";

//@module game

export class FFAGameMode extends GameMode {
	getResult() {
		// Win condition: 90% of total occupied territory.
		const players = playerManager.getPlayers();
		if (players.length && players.every(p => !p.isAlive())) return new FFAGameResult();
		const settings=strategy?.settings;
		if(settings&&(settings.teams||settings.victory!==90)){
			const totals=new Map<number,number>();
			let total=0;
			const team=(id:number)=>settings.teams?id%settings.teams:id;
			for(const p of players){
				total+=p.getTerritorySize();
				totals.set(team(p.id),(totals.get(team(p.id))??0)+p.getTerritorySize());
			}
			for(const [id,size] of totals)if(total&&(size===total||size*100>=total*settings.victory))
				return new FFAGameResult(...players.filter(p=>team(p.id)===id));
			return null;
		}
		const leader = winner(players);
		return leader ? new FFAGameResult(leader) : null;
	}
}

registerGameMode(GameModeIds.FFA, new FFAGameMode());