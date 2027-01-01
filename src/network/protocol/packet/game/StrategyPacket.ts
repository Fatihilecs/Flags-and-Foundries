import type {PacketTransferContext} from "../../DataTransferContext";
import {GameActionPacket} from "./GameActionPacket";

export class StrategyPacket extends GameActionPacket<StrategyPacket> {
	constructor(public readonly player:number,public readonly order:number,public readonly source:number,public readonly target:number,public readonly quoted:number) {super()}
	buildTransferContext(t:PacketTransferContext<StrategyPacket>) {
		t.number("player",10);
		t.number("order",4);
		t.number("source",31);
		t.number("target",31);
		t.number("quoted",26);
	}
}
