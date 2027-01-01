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
import {equal,ok} from "node:assert/strict";
import {FrameClock,MapResolution} from "../src/renderer/MapResolution";

test("fast camera motion and slow stationary frames both retain full detail", () => {
	const view = new MapResolution();
	for (let frame=0; frame<60; frame++) {
		view.move();
		equal(view.frame(frame*16),false);
	}
	for (let time=1000; time<2000; time+=100) equal(view.frame(time),false);
	equal(view.density(390,694,3),2);
	ok(view.density(1400,900,3)**2*1400*900 < 2200001);
});

test("slow gestures switch once and restore phone resolution after settling", () => {
	const view = new MapResolution();
	view.frame(0);
	view.move();
	equal(view.frame(65),false);
	view.move();
	equal(view.frame(135),true);
	equal(view.density(390,694,2),1);
	equal(view.frame(265),false);
	view.move();
	equal(view.frame(315),false);
	equal(view.frame(475),false);
	equal(view.frame(545),true);
	equal(view.density(390,694,2),2);
	equal(view.frame(685),false);
});

test("a long pause between pinch events cannot repeatedly resize the canvas", () => {
	const view = new MapResolution();
	view.frame(0);
	view.frame(90);
	view.move();
	equal(view.frame(210,true),true);
	for (let now=310; now<3000; now+=100) {
		if (now%500 === 10) view.move();
		equal(view.frame(now,true),false);
		equal(view.density(390,694,2),1);
	}
	equal(view.frame(3010),false);
	equal(view.frame(3110),true);
	equal(view.density(390,694,2),2);
});

test("sustained frame stalls reduce the pixel budget and fast frames restore it", () => {
	const view = new MapResolution();
	for(let i=0;i<22;i++) view.frame(i*70);
	equal(view.density(390,740,3),1);
	for(let i=0;i<90;i++) view.frame(1540+i*16);
	equal(view.density(390,740,3),2);
	const software = new MapResolution(true);
	ok(software.density(1024,768,3)**2*1024*768 < 255001);
});

test("a sustained 25 FPS load responds before the old 54ms threshold",()=>{
	const view=new MapResolution();
	for(let frame=0;frame<42;frame++) view.frame(frame*40);
	ok(view.density(960,640,2)<1);
	ok(view.terrainScale<1);
	for(let frame=0;frame<225;frame++) view.frame(1680+frame*16);
	equal(view.terrainScale,1);
});

test("30 FPS at native vsync is stable on 60, 90, 120 and 144 Hz displays",()=>{
	for(const hz of [60,90,120,144]){
		const clock = new FrameClock();
		let rendered=0;
		for(let i=0;i<hz*30;i++) if(clock.due(i*1000/hz,30)) rendered++;
		equal(rendered,900);
	}
});

test("no catch-up burst after a suspended tab or a change to the frame limit",()=>{
	const clock=new FrameClock();
	equal(clock.due(0,30),true);
	equal(clock.due(9999,30),true);
	equal(clock.due(10015,30),false);
	equal(clock.due(10016,60),true);
	equal(clock.due(10017,0),true);
});

test("a paced 30 Hz scene does not reduce detail on a 144 Hz panel",()=>{
	const view=new MapResolution(), clock=new FrameClock();
	for(let i=0;i<144*12;i++) {
		const time=i*1000/144;
		if(clock.due(time,30)) view.frame(time,false,30);
	}
	equal(view.terrainScale,1);
});
