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
import {equal, deepEqual, ok} from "node:assert/strict";
import {armyCount, armyBox, siteBoxes} from "../src/renderer/ArmyLabels";
import type {LabelBox} from "../src/renderer/CityLabels";
import type {GlobeProjection} from "../src/game/action/GlobeProjection";
import type {Strategy} from "../src/game/strategy/Strategy";

test("compact Turkish troop counts never round up to the next unit", () => {
	deepEqual([0, 999, 1000, 12899, 999999, 1000000, 3240600].map(armyCount), [
		"0",
		"999",
		"1 B",
		"12,8 B",
		"999,9 B",
		"1 Mn",
		"3,2 Mn",
	]);
});
test("army strength avoids letters, other badges and the mobile HUD", () => {
	for (const [w, h] of [
		[360, 740],
		[640, 320],
		[960, 640],
	]) {
		const x = w / 2,
			y = h / 2;
		const boxes: LabelBox[] = [[x - 80, y - 8, x + 80, y + 32]];
		const first = armyBox(x, y, 56, 23, w, h, boxes)!;
		ok(first[3] < y - 8);
		const second = armyBox(x, y, 56, 23, w, h, boxes);
		ok(!second || second[1] > y + 32 || second[3] < first[1]);
		equal(armyBox(5, y, 56, 23, w, h, boxes), undefined);
		equal(armyBox(x, 5, 56, 23, w, h, boxes), undefined);
		equal(armyBox(x, h - 5, 56, 23, w, h, boxes), undefined);
	}
});

test("a vertical country name leaves room for strength to its side", () => {
	const boxes: LabelBox[] = [[390, 150, 410, 330]];
	const label = armyBox(400, 240, 54, 22, 800, 480, boxes);
	ok(label && (label[0] > 410 || label[2] < 390));
});

test("a badge avoids a nearby building without losing the army count on a crowded map", () => {
	const name: LabelBox = [130, 408, 260, 436];
	const factory: LabelBox = [185, 440, 205, 462];
	const clear = armyBox(195, 422, 74, 28, 390, 844, [name], [factory]);
	ok(clear && clear[3] < name[1]);
	const dense: LabelBox[] = [name];
	const fallback = armyBox(195, 422, 74, 28, 390, 844, dense, [[0, 0, 390, 844]]);
	ok(fallback && fallback[1] > name[3]);
	equal(dense[1], fallback);
	equal(armyBox(195, 422, 74, 28, 390, 844, [[0, 0, 390, 844]], [factory]), undefined);
});

test("site footprints are shared until camera movement or a change to the sites", () => {
	let projections = 0;
	const g = {
		sites: new Map([[1, {tile: 1}], [2, {tile: 2}]]),
		x: (tile: number) => tile === 1 ? 120 : 1800,
		y: () => 120,
		siteRevision: 1,
	};
	const map = {
		zoom: 2, centerX: 195, centerY: 422, radius: 810, longitude: 0, latitude: 0, pitch: 0,
		project: (x: number, y: number) => {
			projections++;
			return {x, y};
		},
	};
	const read = () => siteBoxes(g as unknown as Strategy, map as unknown as GlobeProjection);
	const boxes = read();
	equal(boxes.length, 1);
	equal(read(), boxes);
	equal(projections, 2);
	map.longitude = 1;
	read();
	equal(projections, 4);
	g.sites.delete(1);
	g.sites.set(3, {tile: 3});
	g.siteRevision++;
	equal(read().length, 0);
	equal(projections, 6);
	map.zoom = 1;
	deepEqual(read(), []);
	equal(projections, 6);
});
