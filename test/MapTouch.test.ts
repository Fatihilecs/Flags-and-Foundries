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
import {deepEqual, equal} from "node:assert/strict";

test("map input distinguishes tap, hold, drag and pinch even on late frames", async () => {
	// Run the real pointer handlers, controlling the order of the input,
	// timer and next paint queues independently of machine speed.
	const listeners = new Map<string, (event: Partial<PointerEvent>) => void>();
	const timers = new Map<number, () => void>();
	const frames = new Map<number, () => void>();
	let sequence = 0;
	function enqueue(queue: Map<number, () => void>, callback: () => void) {
		queue.set(++sequence, callback);
		return sequence;
	}
	function run(queue: Map<number, () => void>) {
		for (const [id, callback] of queue) {
			queue.delete(id);
			callback();
		}
	}
	Object.assign(globalThis, {
		document: {addEventListener: listeners.set.bind(listeners)},
		window: {setTimeout: (callback: () => void) => enqueue(timers, callback)},
		clearTimeout: (id: number) => timers.delete(id),
		requestAnimationFrame: (callback: () => void) => enqueue(frames, callback),
		cancelAnimationFrame: (id: number) => frames.delete(id),
	});
	const {interactionManager: input} = await import("../src/event/InteractionManager");
	const target = Object.assign(new EventTarget(), {id: "GameHudContainer"});
	const events: string[] = [];
	input.draggable.add(target);
	input.foreign = () => {
		events.push("diplomacy");
		return true;
	};
	input.click.register({test: () => true, onClick: () => events.push("tap")});
	input.drag.register({
		test: () => true,
		onDragStart: () => events.push("drag"),
		onDragMove: () => {},
		onDragEnd: () => {},
	});
	function send(type: string, timeStamp: number, x = 100, pointerId = 1) {
		listeners.get(type)!({type, timeStamp, target, x, y: 110, pointerId, pointerType: "touch", button: 0});
	}
	send("pointerdown", 100);
	run(timers);
	send("pointerup", 158);
	run(frames);
	deepEqual(events.splice(0), ["tap"]);

	send("pointerdown", 200);
	send("pointerup", 780);
	run(timers);
	run(frames);
	deepEqual(events.splice(0), ["diplomacy"]);

	send("pointerdown", 1000);
	run(timers);
	run(frames);
	deepEqual(events.splice(0), ["diplomacy"]);
	send("pointerup", 1700);
	deepEqual(events, []);

	send("pointerdown", 1800);
	send("pointermove", 1925, 145);
	run(timers);
	run(frames);
	send("pointerup", 2600, 145);
	deepEqual(events.splice(0), ["drag"]);

	send("pointerdown", 3000);
	send("pointerdown", 3120, 160, 2);
	send("pointerup", 3750, 160, 2);
	send("pointerup", 3810);
	send("pointerdown", 4000);
	send("pointercancel", 4650);
	run(timers);
	run(frames);
	deepEqual(events, []);
	equal(input.touchPoints.size, 0);
});
