import {tr} from "../../i18n/Locale";
import type {Player} from "../player/Player";
import {GameResult} from "./GameResult";


export class FFAGameResult extends GameResult {
	constructor(...winners: Player[]) {
		super(winners);
	}

	getWinnerString(): string {
		if (!this.winners.length) return tr("Berabere");
		if(this.winners.length>1)return tr("Kazanan takım · ")+this.winners.map(p=>p.name).join(", ");
		return tr("Kazanan · ") + this.winners[0].name;
	}
}