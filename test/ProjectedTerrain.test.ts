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
import {equal} from "node:assert/strict";
import {ProjectedTerrain} from "../src/renderer/ProjectedTerrain";
import type {GameGLContext} from "../src/renderer/GameGLContext";

function fixture(complete = true) {
	const canvas = {width:960,height:640};
	const counts = {allocations:0, releases:0, renders:0};
	const noop = () => {};
	const cache = new ProjectedTerrain({
		raw: {
			canvas, activeTexture:noop, bindTexture:noop, framebufferTexture2D:noop,
			enable:noop, disable:noop, clear:noop, FRAMEBUFFER_COMPLETE:1,
			checkFramebufferStatus:() => Number(complete)
		},
		createTexture:() => ++counts.allocations,
		deleteTexture:() => ++counts.releases,
		createFramebuffer:noop, bindFramebuffer:noop, resetFramebuffer:noop, bindTexture:noop
	} as unknown as GameGLContext);
	return {cache,canvas,counts,draw:(key:string) => cache.draw(key,() => counts.renders++)};
}

test("terrain cache skips moving frames, reuses fixed views and invalidates after resize", () => {
	const {cache,canvas,counts,draw} = fixture();
	for (const k of ["a","b","c"]) equal(draw(k),false);
	equal(counts.allocations,0);
	for (let i=0;i<30;i++) equal(draw("c"),true);
	equal(counts.renders,1);
	equal(draw("d"),false);
	equal(draw("d"),true);
	equal(counts.renders,2);
	equal(counts.allocations,2);
	canvas.width++;
	equal(draw("d"),false);
	equal(draw("d"),true);
	equal(counts.renders,3);
	equal(counts.releases,2);
	cache.dispose();
	equal(counts.releases,counts.allocations);
});

test("terrain cache falls back without repeated allocations on unsupported or oversized targets", () => {
	const {draw,canvas,counts} = fixture(false);
	canvas.width=5000;
	for(let i=0;i<5;i++) equal(draw("a"),false);
	equal(counts.allocations,0);
	canvas.width=640;
	for(let i=0;i<5;i++) equal(draw("a"),false);
	equal(counts.allocations,2);
	equal(counts.releases,2);
	equal(counts.renders,0);
});
