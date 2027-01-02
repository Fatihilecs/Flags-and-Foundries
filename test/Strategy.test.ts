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
import {defaults} from "../src/game/strategy/Match";
import {actuallyHandleAttack} from "../src/game/attack/AttackActionValidator";
import {FFAGameMode} from "../src/game/mode/FFAGameMode";
import {test} from "node:test";
import {equal, ok, deepEqual, notEqual} from "node:assert/strict";
import {GameMap} from "../src/map/GameMap";
import {startGame, quitGame} from "../src/game/Game";
import {gameTicker} from "../src/game/GameTicker";
import {GameMode} from "../src/game/mode/GameMode";
import {spawnManager} from "../src/game/player/SpawnManager";
import {territoryManager as tm} from "../src/game/TerritoryManager";
import {TerritoryTransaction} from "../src/game/transaction/TerritoryTransaction";
import {playerManager} from "../src/game/player/PlayerManager";
import {strategy} from "../src/game/strategy/Strategy";
import {tradeGold, winner} from "../src/game/strategy/Balance";
import {boatManager} from "../src/game/boat/BoatManager";
import {StrategyPacket} from "../src/network/protocol/packet/game/StrategyPacket";
import {GameTickPacket} from "../src/network/protocol/packet/game/GameTickPacket";
import {packetRegistry, doPacketValidation} from "../src/network/PacketManager";
import {deserializePacket} from "../src/network/protocol/DataTransferContext";

const w = 160,
	h = 100,
	t = (x: number, y: number) => x + y * w;
function claim(tile: number, id: number) {
	const old = tm.getOwner(tile);
	if (old === id) return;
	const tx = new TerritoryTransaction(playerManager.getPlayer(id), playerManager.getPlayer(old) ?? null);
	tm.conquer(tile, id, tx);
	tx.apply();
}
function match(third = false, client = 0, seed = 345, bots = 499) {
	const types = [false, true].map((navigable) => ({
		name: "tile",
		colorBase: "water",
		colorVariant: 0,
		navigable,
		conquerable: !navigable,
		expansionTime: 50,
		expansionCost: 50,
	}));
	const map = new GameMap("strategy", w, h, types);
	for (let i = 0; i < w * h; i++) {
		const y = Math.floor(i / w);
		map.setTileId(i, y < 10 ? 1 : 0);
		map.distanceMap[i] = y - 10;
	}
	startGame(
		map,
		new (class extends GameMode {
			getResult() {
				return null;
			}
		})(),
		seed,
		third ? [{name: "a"}, {name: "b"}, {name: "c"}] : [{name: "a"}, {name: "b"}],
		client,
		true,
		{...defaults, bots},
	);
	spawnManager.isSelecting = false;
	for (let i = 10 * w; i < w * h; i++) claim(i, third && i % w >= 138 ? 2 : i % w < 80 ? 0 : 1);
	const g = strategy!;
	const [a, b] = g.world.players;
	function run(n: number) {
		for (let i = 0; i < n; i++) g.tick();
	}
	function until(condition: () => boolean, limit = 2000) {
		while (limit-- && !condition()) run(1);
		ok(condition());
	}
	return {g, a, b, run, until};
}
test("price reservation, upgrade, work transfer, ownership, demolition, clean second game", () => {
	const {g, a, b, run} = match();
	const x = t(30, 40),
		y = t(50, 40);
	equal(a.gold, 0);
	run(19);
	equal(a.gold, 0);
	run(1);
	equal(a.gold, 1000);
	run(124 * 20);
	equal(a.gold, 125000);
	equal(g.order(0, "city", 0, x), "");
	equal(a.gold, 0);
	equal(g.price(0, "city"), 250000);
	equal(g.price(0, "port"), 125000);
	ok(g.order(0, "city", 0, y));
	a.gold = 2000000;
	ok(g.order(0, "city", 0, y, 125000));
	ok(g.order(0, "port", 0, y));
	ok(g.order(0, "city", 0, x + 14));
	ok(!g.check(0, "city", 0, x + 15));
	const cap = a.getCapacity(),
		before = a.getTroops();
	run(39);
	equal(a.getCapacity(), cap);
	run(1);
	equal(a.getCapacity(), cap + 25000);
	equal(a.getTroops(), before);
	equal(g.order(0, "upgrade", x, x), "");
	run(40);
	equal(a.cityLevels, 2);
	equal(g.order(0, "city", 0, y), "");
	run(13);
	claim(y, 1);
	run(26);
	equal(b.cityLevels, 0);
	run(1);
	equal(b.cityLevels, 1);
	claim(x, 1);
	equal(a.cityLevels, 0);
	equal(b.cityLevels, 3);
	const old = b.gold;
	equal(g.order(1, "remove", x, x), "");
	equal(b.gold, old);
	ok(g.order(1, "remove", y, y));
	run(100);
	equal(g.order(1, "remove", y, y), "");
	const next = match();
	notEqual(g, next.g);
	equal(next.g.now, 0);
	equal(next.g.sites.size, 0);
	equal(next.a.gold, 0);
	equal(next.g.remaining(1), 0);
});
test("fort coverage never stacks and switches sides immediately", () => {
	const {g, a, run} = match();
	a.gold = 300000;
	const x = t(30, 55);
	equal(g.order(0, "fort", 0, x), "");
	equal(g.order(0, "fort", 0, x + 20), "");
	run(100);
	equal(g.fortified(x + 10), true);
	ok(g.order(0, "upgrade", x, x));
	claim(x, 1);
	equal(g.fortified(x), true);
	equal(g.fortified(x - 20), false);
});
test("factory in either order, rail delivery and loss of a single track", () => {
	for (const reverse of [true, false]) {
		const {g, a, run, until} = match();
		a.gold = 500000;
		const x = t(10, 40),
			y = t(49, 40);
		equal(g.order(0, reverse ? "factory" : "city", 0, x), "");
		equal(g.order(0, reverse ? "city" : "factory", 0, y), "");
		run(42);
		equal(g.rails.length, 1);
		until(() => !!g.trains.length);
		until(() => !g.trains.length);
		equal(a.gold, 300000 + Math.floor(g.now / 20) * 1000);
		until(() => !!g.trains.length);
		claim(x + 7, 1);
		run(1);
		equal(g.trains.length, 0);
		ok(g.rails.every((l) => !l.path.includes(x + 7)));
	}
});
test("water routes, no prepayment, delivery bonuses and capture of an endpoint", () => {
	equal(tradeGold(300, 2), 118000);
	const {g, a, b, run, until} = match();
	a.gold = b.gold = 125000;
	const x = t(15, 10),
		y = t(125, 10);
	equal(g.order(0, "port", 0, x), "");
	equal(g.order(1, "port", 0, y), "");
	until(() => g.trades.length > 0);
	equal(a.gold, Math.floor(g.now / 20) * 1000);
	const first = g.trades[0];
	until(() => !g.trades.includes(first));
	equal(a.gold, b.gold);
	equal(a.gold, Math.floor(g.now / 20) * 1000 + tradeGold(first.path.length - 1, 1));
	until(() => !!g.trades.length);
	claim(y, 0);
	equal(g.trades.length, 0);
	const old = a.gold;
	run(200);
	equal(a.gold, old + 10000);
});
test("piracy pays only the captor at its own dock and protects incoming vessels", () => {
	const {g, a, b, until, run} = match(true);
	a.gold = 375000;
	b.gold = 125000;
	const x = t(23, 10),
		y = t(110, 10);
	g.order(0, "port", 0, x);
	g.order(1, "port", 0, y);
	run(40);
	equal(g.order(0, "ship", x, x - w), "");
	until(() => g.trades.some((d) => d.owner === 1));
	run(5);
	ok(!g.trades.some((d) => d.loot));
	// A third coastline enables hostile trade.
	const c = g.world.players[2];
	claim(t(140, 10), 2);
	c.gold = 125000;
	equal(g.order(2, "port", 0, t(140, 10)), "");
	until(() => g.trades.some((d) => d.loot), 4000);
	const loot = g.trades.find((d) => d.loot)!;
	equal(loot.owner, 0);
	equal(loot.to.tile, x);
	const before = a.gold,
		start = g.now;
	until(() => !g.trades.includes(loot));
	ok(a.gold >= before + loot.bounty + 1000 * (Math.floor(g.now / 20) - Math.floor(start / 20)));
});
test("transport limit, debit, recall, landing and naval loss", () => {
	const {g, a, b, run} = match();
	const start = t(15, 9),
		end = t(110, 10);
	for (let i = 0; i < 4; i++) boatManager.addBoat(a, start, end, 100);
	equal(boatManager.count(0), 3);
	equal(a.getTroops(), 729);
	const boat = boatManager.getBoats()[0];
	for (let i = 0; i < 20; i++) boatManager.tick();
	equal(g.order(0, "recall", boat.id, 0), "");
	ok(!g.medals!.earned.includes("rescue"));
	equal(a.getTroops(), 729);
	for (let i = 0; i < 50; i++) boatManager.tick();
	equal(a.getTroops(), 829);
	for (let i = 0; i < 250; i++) boatManager.tick();
	equal(tm.getOwner(end), 0);
	b.gold = 375000;
	const port = t(120, 10);
	g.order(1, "port", 0, port);
	run(40);
	g.order(1, "ship", port, port - w);
	boatManager.addBoat(a, start, port, 100);
	const after = a.getTroops();
	g.fleet.push({...g.fleet[0], id: 919});
	run(5);
	const convoy = boatManager.getBoats()[0];
	ok(g.contacts.has(convoy));
	run(74);
	equal(convoy.hp, 600);
	run(6);
	equal(convoy.hp, 400);
	run(40);
	equal(convoy.hp, 200);
	run(40);
	ok(g.losses.get(0)?.message.includes(convoy.troops + " asker"));
	equal(g.contacts.size, 0);
	equal(boatManager.count(0), 0);
	equal(a.getTroops(), after);
});
test("SAM intercept, independent reload, fallout, proportional damage and cleanup", () => {
	const {g, a, b, run} = match();
	a.gold = 5000000;
	b.gold = 1500000;
	const x = t(25, 55),
		y = t(120, 55);
	g.order(0, "silo", 0, x);
	g.order(1, "sam", 0, y);
	run(600);
	equal(g.order(0, "atom", x, y), "");
	ok(g.order(0, "atom", x, y));
	ok(g.warnings.has(1));
	run(20);
	ok(g.interceptors.length);
	run(40);
	equal(g.fallout.size, 0);
	ok(g.sites.get(y)!.slots[0] > g.now);
	g.order(1, "remove", y, y);
	run(90);
	equal(g.order(0, "atom", x, y), "");
	const troops = b.getTroops();
	run(60);
	equal(tm.getOwner(y), 65535);
	ok(g.fallout.has(y));
	ok(b.getTroops() < troops);
	claim(y, 0);
	ok(!g.fallout.has(y));
});
test("MIRV spacing, bounded subdivision and deterministic replay", () => {
	const scenario = (client: number) => {
		const {g, a, run} = match(false, client);
		a.gold = 36000000;
		const x = t(20, 22),
			y = t(99, 40);
		g.order(0, "silo", 0, x);
		run(200);
		equal(g.order(0, "mirv", x, y), "");
		run(41);
		const points = g.missiles.map((m) => m.to);
		ok(points.length > 1 && points.length < 10);
		for (const p of points)
			for (const q of points) if (p !== q) ok(Math.abs(g.x(p) - g.x(q)) + Math.abs(g.y(p) - g.y(q)) >= 55);
		run(110);
		return [...g.fallout];
	};
	deepEqual(scenario(0), scenario(1));
});
test("FFA uses occupied land only, strict 90%, no phantom winner", () => {
	const p = (size: number) => ({getTerritorySize: () => size});
	const a = p(90);
	equal(winner([a, p(10)]), null);
	equal(winner([a, p(9)]), a);
	equal(winner([]), null);
	equal(winner([p(0), p(0)]), null);
});
test("strategy packets retain the quote through the tick and pause prevents spending", () => {
	const {a, g} = match();
	a.gold = 125000;
	const action = new StrategyPacket(0, 0, 0, t(25, 60), 125000);
	const packet = new GameTickPacket(0, [action]);
	const bytes = packet.transferContext.serialize(packet, packetRegistry);
	let count = 0;
	packetRegistry.handle(GameTickPacket, function () {
		const p = this.packets[0] as StrategyPacket;
		equal(p.quoted, 125000);
		equal(p.target, action.target);
		gameTicker.start();
		try {
			gameTicker.pause();
			equal(doPacketValidation(p), false);
			gameTicker.resume();
			ok(doPacketValidation(p));
			packetRegistry.getPacketHandler(p.id).call(p);
			count++;
			equal(doPacketValidation(p), false);
			equal(a.gold, 0);
			equal(g.sites.size, 1);
		} finally {
			quitGame();
		}
	});
	deserializePacket(bytes, packetRegistry).handle();
	equal(count, 1);
});

test("a simultaneous loss of all occupied land ends FFA in a draw", () => {
	const {g, a, b, run} = match();
	const center = t(80, 55),
		silo = t(50, 55);
	for (const p of [a, b]) {
		const outside = [];
		for (let i = w * 10; i < w * h; i++) if (tm.getOwner(i) === p.id && g.dist(i, center) > 80) outside.push(i);
		g.world.clear(p.id, outside);
	}
	a.gold = 6000000;
	equal(g.order(0, "silo", 0, silo), "");
	run(200);
	equal(g.order(0, "hydrogen", silo, center), "");
	run(41);
	equal(a.getTerritorySize() + b.getTerritorySize(), 0);
	equal(g.sites.size, 0);
	equal(new FFAGameMode().getResult()?.getWinnerString(), "Berabere");
});
test("a failed interception consumes its slot and the incoming missile survives", () => {
	const {g, a, b, run} = match(false, 0, 1500);
	a.gold = 6000000;
	b.gold = 1500000;
	const x = t(25, 55),
		y = t(120, 55);
	g.order(0, "silo", 0, x);
	g.order(1, "sam", 0, y);
	run(600);
	equal(g.order(0, "hydrogen", x, y), "");
	run(20);
	equal(g.interceptors[0].success, false);
	ok(g.sites.get(y)!.slots[0] > g.now);
	run(40);
	ok(g.fallout.has(y));
	equal(g.warnings.size, 0);
});

test("A threatened transport can recall before the first shot and return its troops", () => {
	const {g, a, b, run} = match();
	const port = t(120, 10);
	b.gold = 375000;
	g.order(1, "port", 0, port);
	run(40);
	g.order(1, "ship", port, port - w);
	const before = a.getTroops();
	boatManager.addBoat(a, t(15, 9), port, 100);
	const boat = boatManager.getBoats()[0];
	for (let i = 0; i < 16; i++) {
		boatManager.tick();
		run(1);
	}
	ok(g.contacts.has(boat));
	equal(g.order(0, "recall", boat.id, 0), "");
	ok(!g.medals!.earned.includes("rescue"));
	for (let i = 0; i < 25; i++) {
		boatManager.tick();
		run(1);
	}
	equal(g.contacts.size, 0);
	equal(boatManager.count(0), 0);
	equal(a.getTroops(), before);
	equal(g.losses.size, 0);
	ok(g.medals!.earned.includes("rescue"));
});

test("date line shortens naval interpolation and radar only on a wrapping map", () => {
	for (const wrap of [false, true]) {
		const {g, run} = match();
		g.world.wrapSea = wrap;
		const left = t(0, 5),
			right = t(w - 1, 5);
		const unit = (owner: number, tile: number) => ({
			id: owner + 1,
			owner,
			tile,
			center: tile,
			hp: 1000,
			next: 0,
			path: [tile],
			index: 0,
		});
		const a = unit(0, left),
			b = unit(1, right);
		g.fleet.push(a, b);
		if (wrap) {
			equal(g.sailing({...a, path: [left, right], index: 0.5}).dx, -1);
			equal(g.sailing({...b, path: [right, left], index: 0.5}).dx, 1);
		}
		run(5);
		equal(a.hp < 1000, wrap);
		equal(b.hp < 1000, wrap);
	}
});

test("pacts stop attacks, expire without penalty, renew by consent and punish betrayal", () => {
	const {g, a, run} = match(true);
	const d = g.diplomacy;
	ok(d.act(0, 1, "pact"));
	run(400);
	ok(!d.act(1, 0, "accept"));
	ok(d.act(0, 1, "pact") && d.act(1, 0, "accept"));
	const troops = a.getTroops();
	actuallyHandleAttack(a, 1, 400);
	equal(a.getTroops(), troops);
	equal(d.remaining(1, 0), 6000);
	run(5399);
	equal(d.expiring(0, 600).length, 0);
	run(1);
	equal(d.expiring(0, 600)[0].id, 1);
	ok(d.act(1, 0, "extend") && d.act(0, 1, "accept"));
	equal(d.remaining(0, 1), 6600);
	equal(d.expiring(0, 600).length, 0);
	run(6600);
	ok(!d.allied(0, 1));
	equal(d.score(0, 1), 0);
	ok(d.act(0, 1, "pact") && d.act(1, 0, "accept") && d.act(1, 0, "betray"));
	equal(d.score(1, 2), -20);
	ok(d.traitors.has(1));
	run(600);
	ok(!d.traitors.has(1));
	actuallyHandleAttack(a, 1, 400);
	ok(a.getTroops() < troops);
});
test("bot sends actual aid, respects capacity and forgets old events", () => {
	const {g, a, b, run} = match();
	const d = g.diplomacy;
	g.world.bot = (id) => id === 1;
	d.trait[1] = 1;
	ok(d.act(0, 1, "pact"));
	run(400);
	ok(d.allied(0, 1));
	ok(d.act(0, 1, "help"));
	const troops = a.getTroops(),
		total = troops + b.getTroops();
	run(60);
	ok(a.getTroops() > troops);
	equal(a.getTroops() + b.getTroops(), total);
	ok(d.score(1, 0) >= 20);
	b.addTroops(b.getCapacity());
	equal(d.cap(0, 1, "troops"), 0);
	ok(!d.act(0, 1, "troops", 1));
	run(12000);
	equal(d.score(0, 1), 0);
});
test("embargo cancels bilateral port traffic only and lifted routes resume", () => {
	const {g, a, b, run, until} = match(true);
	a.gold = b.gold = g.world.players[2].gold = 500000;
	for (const [id, x] of [15, 112, 145].entries()) equal(g.order(id, "port", 0, t(x, 10)), "");
	const bilateral = () => g.trades.some((d) => d.owner + d.recipient === 1);
	until(bilateral);
	ok(g.diplomacy.act(0, 1, "ban"));
	run(500);
	ok(!bilateral());
	ok(!g.exchange(0, 1));
	until(() => g.trades.some((d) => d.recipient === 2 || d.owner === 2));
	ok(g.diplomacy.act(0, 1, "open"));
	until(bilateral);
});
test("only teams pool territory for victory", () => {
	const {g} = match(true, 0, 345, 0);
	const mode = new FFAGameMode();
	g.settings.victory = 60;
	g.diplomacy.act(0, 2, "pact");
	g.diplomacy.act(2, 0, "accept");
	equal(mode.getResult(), null);
	g.settings.teams = 2;
	deepEqual(
		mode.getResult()?.winners.map((p) => p.id),
		[0, 2],
	);
	ok(!mode.canAttack(2, 0));
});
test("overseas pocket gets relief by sea, blockade weakens it and lifting blockade restores supply", () => {
	const {g, a, run} = match();
	g.settings.siege = true;
	for (let y = 10; y < 16; y++) for (let x = 94; x < 101; x++) claim(t(x, y), 0);
	a.gold = 1000000;
	for (const x of [20, 97]) equal(g.order(0, "port", 0, t(x, 10)), "");
	run(80);
	equal(g.supply.pockets.size, 0);
	g.supply.hit(1, 0, t(101, 12), 30);
	run(320);
	equal(g.supply.pockets.get(0)?.[0].state, "İkmal ulaştı");
	const tile = t(59, 9);
	g.fleet.push({owner: 1, id: 90, tile, center: tile, hp: 100, next: 0, path: [], index: 0});
	const step = (n: number) => {
		for (let i = 0; i < n; i++) {
			g.now += 40;
			g.supply.tick();
		}
	};
	step(16);
	ok(g.supply.isWeak(t(96, 12)));
	equal(g.supply.pockets.get(0)?.[0].state, "Ablukayı kır");
	g.fleet.length = 0;
	step(8);
	ok(!g.supply.isWeak(t(96, 12)));
	equal(g.supply.pockets.get(0)?.[0].state, "İkmal ulaştı");
});
test("inland encirclement recovers through corridor, then surrenders locally to main contributor", () => {
	const {g, a, run} = match(true);
	g.settings.siege = true;
	const troops = a.getTroops();
	for (let y = 30; y < 35; y++) for (let x = 90; x < 96; x++) claim(t(x, y), 0);
	claim(t(96, 32), 2);
	g.supply.hit(1, 0, t(89, 32), 10);
	run(680);
	ok(g.supply.isWeak(t(93, 32)));
	for (let x = 80; x < 90; x++) claim(t(x, 32), 0);
	run(40);
	ok(!g.supply.isWeak(t(93, 32)));
	ok(g.medals!.earned.includes("corridor"));
	claim(t(88, 32), 1);
	g.supply.hit(1, 0, t(88, 32), 10);
	g.supply.hit(2, 0, t(96, 32), 35);
	run(1280);
	equal(tm.getOwner(t(93, 32)), 2);
	equal(a.getTroops(), troops);
	const fresh = match().g;
	equal(fresh.supply.pockets.size, 0);
	equal(fresh.anchors.size, 0);
	equal(fresh.diplomacy.events.size, 0);
	equal(fresh.settings.siege, false);
});

test("an allied fleet neither locks transports nor steals its partner's cargo", () => {
	const {g, a, b, run} = match(true);
	a.gold = b.gold = g.world.players[2].gold = 500000;
	for (const [id, x] of [20, 98, 146].entries()) equal(g.order(id, "port", 0, t(x, 10)), "");
	run(40);
	equal(g.order(0, "ship", t(20, 10), t(20, 9)), "");
	boatManager.addBoat(b, t(98, 9), t(20, 10), 100);
	const convoy = boatManager.getBoats()[0];
	ok(g.diplomacy.act(0, 1, "pact") && g.diplomacy.act(1, 0, "accept"));
	let sawCargo = false;
	for (let i = 0; i < 800; i++) {
		run(1);
		sawCargo ||= g.trades.some((d) => d.owner === 1 && d.recipient === 2);
		ok(!g.trades.some((d) => d.loot));
	}
	ok(sawCargo);
	equal(convoy.hp, 600);
	equal(g.contacts.size, 0);
});
test("merchant protects trade, opportunist prefers two fronts and both respond to attacks", () => {
	const {g} = match(true);
	const d = g.diplomacy;
	d.trait[0] = 2;
	ok(g.exchange(0, 1));
	equal(d.choose(0, [1]), null);
	d.trait[0] = 3;
	d.hostile(3, 2);
	d.hostile(4, 2);
	equal(d.choose(0, [1, 2]), 2);
	d.hostile(1, 0);
	for (let i = 0; i < 6; i++) {
		d.trait[0] = i;
		equal(d.choose(0, [2, 1]), 1);
	}
});
test("diplomatic action round-trips through tick and rejects duplicates and invalid commands", () => {
	const {g} = match();
	const packet = new GameTickPacket(0, [new StrategyPacket(0, 14, 0, 1, 0)]);
	const bytes = packet.transferContext.serialize(packet, packetRegistry);
	packetRegistry.handle(GameTickPacket, function () {
		const action = this.packets[0] as StrategyPacket;
		equal(action.order, 14);
		gameTicker.start();
		try {
			ok(!doPacketValidation(new StrategyPacket(0, 14, 99, 1, 0)));
			ok(doPacketValidation(action));
			packetRegistry.getPacketHandler(action.id).call(action);
			ok(!doPacketValidation(action));
			equal(g.diplomacy.offers[0].kind, "pact");
		} finally {
			quitGame();
		}
	});
	deserializePacket(bytes, packetRegistry).handle();
});
test("match modifiers apply to income, weapons, transport and construction", () => {
	const {g, a, run} = match();
	g.settings.economy = 2;
	g.settings.nuclear = false;
	g.settings.banned = ["port", "transport"];
	g.settings.diplomacy = false;
	run(20);
	equal(a.gold, 2000);
	a.gold = 1000000;
	ok(g.order(0, "port", 0, t(20, 10)));
	ok(g.order(0, "silo", 0, t(20, 20)));
	ok(!g.diplomacy.act(0, 1, "pact"));
	boatManager.addBoat(a, t(15, 9), t(110, 10), 100);
	equal(boatManager.count(0), 0);
});

test("client feedback only fires for accepted actions, credited deliveries and actual combat", () => {
	const {g, a, b, run, until} = match(false, 0, 345, 0);
	const sent: string[] = [];
	g.feedback = {
		order(owner, kind) { sent.push(owner+" "+kind); },
		diplomacy(from, to, kind, ok) { sent.push(from+" "+to+" "+kind+" "+ok); },
		income(owner, rail) { sent.push(owner+" income "+rail); },
		advance(owner, target) { sent.push(owner+" against "+target); },
		transport(owner) { sent.push(owner+" transport"); },
		contact(owner) { sent.push(owner+" contact"); },
		shot(owner, target, _tile, sunk) { sent.push(owner+" hit "+target+" "+sunk); },
		impact(_tile, blocked) { sent.push("intercepted "+blocked); },
	};
	ok(g.order(0, "city", 0, t(30,40)));
	equal(g.diplomacy.act(0,0,"pact"),false);
	deepEqual(sent,[]);
	a.gold = 8000000;
	b.gold = 4000000;
	equal(g.order(0,"city",0,t(10,40)),"");
	equal(g.order(0,"factory",0,t(51,40)),"");
	equal(g.diplomacy.act(0,1,"pact"),true);
	equal(g.diplomacy.act(1,0,"decline"),true);
	deepEqual(sent,["0 city","0 factory","0 1 pact true","1 0 decline true"]);
	until(()=>sent.includes("0 income true"));
	actuallyHandleAttack(a,1,100);
	ok(sent.includes("0 against 1"));
	const port=t(120,10);
	equal(g.order(1,"port",0,port),"");
	run(40);
	equal(g.order(1,"ship",port,port-w),"");
	boatManager.addBoat(a,t(15,9),port,100);
	run(5);
	ok(sent.indexOf("0 transport")>=0);
	ok(sent.indexOf("0 contact")>sent.indexOf("0 transport"));
	equal(sent.filter(s=>s.includes(" hit ")).length,0);
	run(170);
	deepEqual(sent.filter(s=>s.includes(" hit ")),["1 hit 0 false","1 hit 0 false","1 hit 0 true"]);
	const x=t(25,67), y=t(120,55);
	equal(g.order(0,"silo",0,x),"");
	equal(g.order(1,"sam",0,y),"");
	run(600);
	equal(g.order(0,"atom",x,y),"");
	run(70);
	ok(sent.includes("intercepted true"));
	equal(g.order(1,"remove",y,y),"");
	run(90);
	equal(g.order(0,"atom",x,y),"");
	run(70);
	ok(sent.includes("intercepted false"));
	quitGame();
});

import {newRecord, victory, trackLand, checkSites} from "../src/game/strategy/Medals";
import type {Site} from "../src/game/strategy/Strategy";
test("medals count completed factories once and require known history for victory conditions", () => {
	const {g,a,run} = match();
	a.gold = 3000000;
	const r = g.medals!;
	const x = t(30,40);
	equal(g.order(0,"factory",0,x),"");
	run(39);
	equal(r.factories,0);
	run(1);
	ok(r.earned.includes("spark"));
	equal(g.order(0,"upgrade",x,x),"");
	run(40);
	equal(r.factories,1);
	g.settings.randomCountry = true;
	g.settings.nations = [{name:"Test",code:"xx",runs:[]}];
	victory(g);
	victory(g);
	deepEqual(r.earned,["spark","dice","chimney","wolf"]);
	g.medals = newRecord(0,false);
	victory(g);
	deepEqual(g.medals.earned,[]);
	g.medals = newRecord(0);
	g.medals.factories = 2;
	g.settings.teams = 2;
	g.settings.randomCountry = false;
	victory(g);
	deepEqual(g.medals.earned,[]);
});
test("alliance extension in the last five seconds awards both pact medals and excludes lone wolf", () => {
	const {g,run} = match();
	const d = g.diplomacy;
	ok(d.act(0,1,"pact") && d.act(1,0,"accept"));
	run(5900);
	ok(d.act(1,0,"extend") && d.act(0,1,"accept"));
	victory(g);
	deepEqual(g.medals!.earned.filter(x => x !== "crown"),["pact","deadline"]);
});
test("crown streak resets on losing the lead and unlocks after 1200 continuous ticks", () => {
	const {g,a,b,run} = match();
	a.addTroops(500);
	run(1199);
	ok(!g.medals!.earned.includes("crown"));
	b.addTroops(1000);
	run(1);
	equal(g.medals!.reign,0);
	a.addTroops(2000);
	run(1200);
	ok(g.medals!.earned.includes("crown"));
});
test("recovery needs a 90 percent loss and the full peak, sites count buildings not upgrades", () => {
	const r = newRecord(0);
	for (const area of [999,1,2400,241,2400,240,2399]) trackLand(r,area);
	deepEqual(r.earned,[]);
	trackLand(r,2400);
	const sites = new Set<Site>();
	for (const kind of ["city","port","factory"] as const)
		for (let n=0;n<3;n++) sites.add({kind,tile:sites.size,owner:0,level:3,slots:[],dock:-1,finish:0});
	const last = [...sites][8];
	last.level=0;
	checkSites(r,sites);
	deepEqual(r.earned,["phoenix"]);
	last.level=1;
	checkSites(r,sites);
	deepEqual(r.earned,["phoenix","foundry"]);
});
test("first voyage waits for a foreign delivery", () => {
	const {g,a,b,run,until} = match();
	a.gold=b.gold=500000;
	equal(g.order(0,"port",0,t(15,10)),"");
	equal(g.order(1,"port",0,t(112,10)),"");
	run(40);
	ok(!g.medals!.earned.includes("voyage"));
	until(()=>g.medals!.earned.includes("voyage"),4000);
});
