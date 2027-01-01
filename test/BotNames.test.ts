import {test} from "node:test";
import {equal,notEqual,ok} from "node:assert/strict";
import {botNames} from "../src/game/bot/BotNames";

test("a full 500-player match uses unique countries and leaders without numbered bots",()=>{
	for(const seed of [0,-1,17,100,2147483647]) {
		const first = botNames(seed,[]).country();
		const names = botNames(seed,[first]);
		const all = new Set([first]);
		for(let id=1; id<=499; id++) {
			const name=names.country(), leader=names.leader("");
			ok(!/bot |\d/i.test(name+" "+leader));
			ok(leader.includes(" "));
			all.add(name);
			all.add(leader);
		}
		equal(all.size,999);
	}
});

test("roster is deterministic for replay, varies with seed and respects a human name",()=>{
	const a=botNames(123,[]),b=botNames(123,[]);
	equal(a.country(),b.country());
	const leader=a.leader("tr");
	equal(leader,b.leader("tr"));
	const c=botNames(123,[leader]);
	c.country();
	notEqual(leader,c.leader("tr"));
	notEqual(botNames(2,[]).country(),botNames(12,[]).country());
	ok(botNames(345,[]).leader("sy").includes(" "));
});
