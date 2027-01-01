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
import {equal, ok, deepEqual} from "node:assert/strict";
import {readFileSync, existsSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {Land, neighbors} from "../src/game/strategy/Land";
import {defaults, validateMatch, type Nation} from "../src/game/strategy/Match";

test("horizontal labels follow the largest connected land after a split and ignore islands", () => {
	const owners = new Uint16Array(80 * 32),
		land = new Land(owners, 80, false);
	for (let x = 2; x < 65; x++)
		for (let y = 5; y < 20; y++) owners[x + 80 * (y + Math.floor(Math.sin(x / 14) * 3))] = 1;
	owners[79] = 1;
	function curve() {
		const border = new Set<number>();
		owners.forEach((id, t) => {
			if (id === 1)
				neighbors(t, 80, owners.length, false, (n) => {
					if (!owners[n]) border.add(t);
				});
		});
		const shape = land.spine(1, border)!;
		ok(shape.span > 4);
		const p = shape.anchor;
		equal(owners[Math.floor(p.x) + 80 * Math.floor(p.y)], 1);
		return shape.anchor.x;
	}
	const before = curve();
	ok(before > 25 && before < 40);
	for (let y = 0; y < 32; y++) owners[24 + y * 80] = 0;
	ok(curve() > before + 6 && curve() < 65);
	equal("iı şğçöü".toLocaleUpperCase("tr-TR"), "İI ŞĞÇÖÜ");
});
test("only World joins land across the date line", () => {
	const owners = new Uint16Array(200);
	const border = new Set<number>();
	for (let y = 2; y <= 6; y++)
		for (let x = -4; x < 5; x++) {
			const t = ((x + 20) % 20) + 20 * y;
			owners[t] = 1;
			if (x === -4 || x === 4 || y === 2 || y === 6) border.add(t);
		}
	equal(new Land(owners, 20, false).parts(1, border).length, 2);
	const globe = new Land(owners, 20, true);
	equal(globe.parts(1, border).length, 1);
	const x = globe.spine(1, border)!.anchor.x;
	ok(x < 2 || x > 18);
});
test("both local rosters have disjoint runs and local flags", () => {
	for (const [id, width] of [
		["N858Os", 1280],
		["zBgFOr", 2560],
	] as const) {
		const countries: Nation[] = JSON.parse(readFileSync("resources/atlas/" + id + ".nations.json", "utf8"));
		const claimed = new Uint8Array(width * 1280);
		const data = gunzipSync(readFileSync("resources/atlas/" + id + ".routes-v1.bin"));
		const distance = new Int16Array(data.buffer, data.byteOffset + claimed.length * 2, claimed.length);
		equal(new Set(countries.map((p) => p.code)).size, countries.length);
		for (const p of countries) {
			ok(existsSync("resources/atlas/flags/" + p.code + ".svg"), p.code);
			ok(p.runs.length > 0);
			for (let i = 0; i < p.runs.length; i += 2) {
				const a = p.runs[i],
					b = p.runs[i + 1];
				ok(a >= 0 && b < claimed.length && a <= b);
				for (let j = a; j <= b; j++) {
					if (distance[j] < 0) throw Error(p.code + " claims sea at " + j);
					if (claimed[j]++) throw Error(p.code + " overlaps at " + j);
				}
			}
		}
	}
});
test("setup rejects invalid teams, speeds and thresholds", () => {
	equal(validateMatch(defaults), "");
	for (const change of [
		{bots: 0},
		{bots: 1, teams: 3},
		{teams: 1},
		{speed: 0},
		{economy: 3},
		{victory: 50},
		{gold: -1},
		{troops: 0},
	])
		ok(validateMatch({...defaults, ...change}));
});
test("short press clicks once, hold and right click consume release, drag cancels hold", async () => {
	const handlers: Record<string, (e: object) => void> = {};
	const hud = {id: "GameHudContainer"};
	Object.assign(globalThis, {
		window: globalThis,
		requestAnimationFrame: (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 0),
		cancelAnimationFrame: clearTimeout,
		document: {addEventListener: (name: string, fn: (e: object) => void) => (handlers[name] = fn)},
	});
	const {interactionManager: m} = await import("../src/event/InteractionManager");
	const events: string[] = [];
	m.draggable.add(hud as unknown as EventTarget);
	m.click.register({test: () => true, onClick: () => events.push("click")});
	m.foreign = () => {
		events.push("wheel");
		return true;
	};
	m.drag.register({
		test: () => true,
		onDragStart: () => events.push("drag"),
		onDragMove: () => {},
		onDragEnd: () => {},
	});
	const send = (type: string, button = 0, x = 10) =>
		handlers[type]({
			type, button, x, y: 10, pointerId: 1, pointerType: button ? "mouse" : "touch",
			target: hud, timeStamp: performance.now(),
		});
	const wait = () => new Promise((r) => setTimeout(r, 530));
	send("pointerdown");
	send("pointerup");
	send("pointerdown");
	await wait();
	send("pointerup");
	send("pointerdown", 2);
	send("pointerup", 2);
	send("pointerdown");
	send("pointermove", 0, 30);
	await wait();
	send("pointerup");
	deepEqual(events, ["click", "wheel", "wheel", "drag"]);
});

test("Türkiye and Syria use central owned land in both map projections", () => {
	for (const [id, w] of [
		["N858Os", 1280],
		["zBgFOr", 2560],
	] as const) {
		const countries: Nation[] = JSON.parse(readFileSync("resources/atlas/" + id + ".nations.json", "utf8"));
		for (const code of ["tr", "sy"]) {
			const owners = new Uint16Array(w * 1280);
			const runs = countries.find((n) => n.code === code)!.runs;
			let sumX = 0,
				sumY = 0,
				count = 0;
			for (let i = 0; i < runs.length; i += 2)
				for (let t = runs[i]; t <= runs[i + 1]; t++) {
					owners[t] = 1;
					sumX += (t % w) + 0.5;
					sumY += Math.floor(t / w) + 0.5;
					count++;
				}
			const border = new Set<number>();
			const wrap = w === 2560;
			owners.forEach((a, t) => {
				if (!a) return;
				if (t % w === 0 || t % w === w - 1) border.add(t);
				neighbors(t, w, owners.length, wrap, (n) => {
					if (!owners[n]) border.add(t);
				});
			});
			const land = new Land(owners, w, wrap);
			const shape = land.spine(1, border)!;
			const {x, y} = shape.anchor;
			equal(owners[Math.floor(x) + w * Math.floor(y)], 1);
			ok(
				Math.hypot(x - sumX / count, y - sumY / count) < Math.sqrt(count) * 0.26,
				JSON.stringify({id, code, shape, cx: sumX / count, cy: sumY / count}),
			);
			deepEqual(land.spine(1, new Set([...border].reverse())), shape);
		}
	}
});
