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
import {equal, ok} from "node:assert/strict";
import {GlobeProjection} from "../src/game/action/GlobeProjection";

for (const width of [1280, 2560]) {
	test("Visible tiles round-trip through the camera, width " + width, () => {
		const globe = new GlobeProjection();
		globe.reset(width, 1280, 864, 530);
		for (const angle of [0, 0.7, -0.85, 1.5, 3.13]) {
			globe.longitude = angle;
			globe.latitude = angle * 0.4;
			let visible = 0;
			for (let y = 0; y < 1280; y += 23) {
				for (let x = 0; x < width; x += 19) {
					const point = globe.project(x + 0.5, y + 0.5);
					if (!point) continue;
					equal(globe.index(point.x, point.y), y * width + x);
					visible++;
				}
			}
			if (angle === 0) ok(visible > 1000);
		}
	});

	test("Pinch and rotation preserve target, width " + width, () => {
		const globe = new GlobeProjection();
		globe.reset(width, 1280, 400, 800);
		const tile = globe.index(230, 364);
		ok(tile > 65535);
		globe.transform(230, 364, 263, 351, 2.5);
		equal(globe.index(263, 351), tile);
		globe.transform(263, 351, 198, 399, 1);
		equal(globe.index(198, 399), tile);
		const center = globe.index(200, 400);
		globe.resize(800, 400);
		equal(globe.index(400, 200), center);
	});
}

test("Space and the back hemisphere are non-interactive", () => {
	const globe = new GlobeProjection();
	globe.reset(2560, 1280, 800, 600);
	equal(globe.index(0, 0), -1);
	equal(globe.project(0, 640), null);
});

test("Europe stays on a bounded patch with non-interactive surrounding ocean", () => {
	const globe = new GlobeProjection();
	globe.reset(1280, 1280, 800, 600);
	equal(globe.spanX, 2.12);
	equal(globe.spanY, 2.12);
	equal(globe.index(400 + globe.radius * 0.97, 300), -1);
	for (let i = 0; i < 12; i++) globe.transform(400, 300, 400 - globe.radius / 2, 300, 1);
	equal(globe.longitude, globe.spanX / 2);
});

test("Focus takes the short route over the date line and orbit restores radius", () => {
	const globe = new GlobeProjection();
	globe.reset(2560, 1280, 900, 640);
	const radius = globe.radius;
	globe.longitude = Math.PI - 0.01;
	const focus = globe.flight({x: 3.5, y: 487.5, size: 5});
	focus(0.5);
	ok(Math.abs(globe.longitude) > 3);
	focus(1);
	equal(globe.index(450, 320), 487 * 2560 + 3);
	ok(globe.radius > radius);
	globe.flight()(1);
	ok(Math.abs(globe.radius - radius) < 1e-8);
});

test("Oblique view keeps the pinch anchor and picks tiles on both sides of the equator", () => {
	for (const width of [1280,2560]) for (const y of [212.5,640.5,1070.5]) {
		const camera = new GlobeProjection();
		camera.reset(width,1280,900,600);
		camera.flight({x:610.5,y,size:1,zoom:7})(1);
		const p = camera.project(624.5,y+11)!;
		camera.transform(p.x,p.y,531,357,4);
		ok(camera.pitch > .9);
		equal(camera.index(531,357),Math.floor(y+11)*width+624);
		const target = camera.project(624.5,y+11)!;
		ok(Math.hypot(target.x-531,target.y-357)<1e-6);
		const center = camera.index(450,300);
		camera.maxPitch = 0;
		equal(camera.pitch,0);
		equal(camera.index(450,300),center);
	}
});

test("ambience lookup never forces a synchronous GPU terrain pick", () => {
	const globe = new GlobeProjection();
	globe.reset(2560,1280,1024,768);
	const center = globe.index(512,384);
	let picks = 0;
	globe.relief = {pick: () => ++picks, heightAt: () => 0};
	equal(globe.seaLevelIndex(512,384),center);
	equal(globe.seaLevelIndex(0,0),-1);
	equal(picks,0);
	equal(globe.index(512,384),1);
});
