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
import {strict as assert} from "node:assert";
import {test} from "node:test";
import {attackPower, count, elapsedTime, percent, shortCount} from "../src/ui/foundry/Readout";
import {CityIndex, placeName} from "../src/renderer/MapDetails";
import {wheelLayout} from "../src/ui/element/OrderWheel";

test("the attack readout uses the exact integer carried by the command", () => {
	assert.equal(attackPower(-1), 0);
	assert.equal(attackPower(0), 0);
	assert.equal(attackPower(500), 333);
	assert.equal(attackPower(1000), 1000);
	assert.equal(attackPower(1500), 1000);
	for (let n = 0; n < 1000; ++n) {
		const value = attackPower(n);
		assert.ok(Number.isInteger(value));
		assert.ok(value <= attackPower(n + 1));
	}
	assert.equal(percent(attackPower(500) / 1000), "%33,3");
	assert.equal(Math.floor((1824500 * attackPower(500)) / 1000), 607558);
});

test("the compact HUD keeps Turkish separators and displays match time beyond one hour", () => {
	assert.equal(count(5350900.94), "5.350.900");
	assert.equal(shortCount(9999), "9.999");
	assert.equal(shortCount(10200), "10,2 B");
	assert.equal(shortCount(5350900), "5,4 Mn");
	assert.equal(shortCount(5300000000), "5,3 Mr");
	assert.equal(percent(0), "%0");
	assert.equal(percent(1), "%100");
	assert.equal(percent(0.00019), "%0,019");
	assert.equal(elapsedTime(59999), "00:59");
	assert.equal(elapsedTime(3601000), "60:01");
});

test("localized map labels keep their source coordinates and search keys", () => {
	const cities = new CityIndex(
		[
			[10, 20, 5, "Damascus", 1],
			[21, 18, 4, "Tbilisi", 1],
		],
		1280,
	);
	for (const [name, local, query] of [
		["Damascus", "Şam", "sam"],
		["Tbilisi", "Tiflis", "TİFLİS"],
	]) {
		assert.equal(placeName(name), local);
		assert.equal(cities.search(query)[0], cities.search(name)[0]);
		assert.equal(cities.search(query)[0][3], name);
	}
	assert.equal(placeName("Ankara"), "Ankara");
});

test("on phones the wheel clears toolbars, incoming offers and safe areas", () => {
	for (const [width, height] of [
		[320, 568],
		[390, 844],
		[640, 360],
		[844, 390],
		[1280, 800],
	]) {
		const portrait = width < height;
		const left = portrait ? 9 : 18,
			right = width - left;
		const top = portrait ? 59 : 50,
			bottom = height - (portrait ? 66 : 62);
		const blocks = [
			{left, right: left + 42, top, bottom: top + 120},
			{left, right: left + 244, top: bottom - 48, bottom: bottom - 4},
			{left: right - 42, right, top: bottom - 88, bottom: bottom - 4},
		];
		for (const x of [left, width / 2, right])
			for (const y of [top, height / 2, bottom]) {
				const wheel = wheelLayout(x, y, width, height, {left, right, top, bottom, blocks});
				assert.ok(wheel.top >= top && wheel.left >= left);
				assert.ok(wheel.top + wheel.size <= bottom && wheel.left + wheel.size <= right);
				assert.ok(wheel.size >= 192);
				const r = wheel.size / 2,
					cx = wheel.left + r,
					cy = wheel.top + r;
				for (const b of blocks) {
					const dx = Math.max(b.left - cx, cx - b.right, 0);
					const dy = Math.max(b.top - cy, cy - b.bottom, 0);
					assert.ok(Math.hypot(dx, dy) >= r, `Blocked at ${width}x${height} (${x},${y})`);
				}
			}
	}
});
