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
