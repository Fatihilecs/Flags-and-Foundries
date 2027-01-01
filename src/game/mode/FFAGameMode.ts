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