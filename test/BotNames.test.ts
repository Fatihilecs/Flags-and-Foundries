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
