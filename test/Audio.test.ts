import {strict as assert} from "node:assert";
import {test} from "node:test";
import {statSync} from "node:fs";
import {Director, tracks} from "../src/audio/Director";
import {readVolumes, volumeDefaults} from "../src/audio/Mixer";
import {clips} from "../src/audio/Sprites";

test("the music director lets a phrase finish and escalates only sustained conflict", () => {
	const d = new Director(0);
	assert.equal(d.update(0, 300, 0, false), "opening");
	d.event("war", 4);
	d.event("war", 4.03);
	assert.equal(d.update(8, 300, 1, false), "opening");
	assert.equal(d.update(27, 300, 1, false), "tension");
	d.event("war", 28);
	d.event("war", 33);
	assert.equal(d.update(34, 300, 2, false), "tension");
	assert.equal(d.update(40, 300, 1, false), "war");
	assert.equal(d.update(49, 90, 1, false), "war");
	assert.equal(d.update(54, 72, 1, false), "decline");
	assert.equal(d.update(95, 232, 0, false), "peace");
});

test("missile warnings preempt calm play and routine activities never replace combat", () => {
	const d = new Director(0);
	d.event("industry", 14);
	assert.equal(d.update(27, 160, 0, false), "industry");
	d.event("diplomacy", 40);
	assert.equal(d.update(42, 160, 0, true), "war");
	assert.equal(d.update(45, 160, 0, false), "war");
	assert.equal(d.update(78, 160, 0, false), "diplomacy");
});

test("new matches start clean, long quiet games rotate through the catalogue", () => {
	const d = new Director(5);
	assert.equal(d.update(7, 2, 0, false), "opening");
	for (const [i, track] of ["peace", "industry", "diplomacy", "opening"].entries())
		assert.equal(d.update(250 * (i + 1), 3, 0, false, true), track);
	assert.equal(new Director(99).update(105, 0, 0, false), "opening");
});

test("saved levels accept real zeros and reject bad preferences", () => {
	for (const data of ["oops", "null", '{"ambient":false}', null])
		assert.deepEqual(readVolumes(data), volumeDefaults);
	assert.deepEqual(readVolumes('{"music":0,"ambient":120,"combat":-6,"ui":39.8}'), {
		...volumeDefaults,
		music: 0,
		ambient: 100,
		combat: 0,
		ui: 40,
	});
});

test("all music and effect banks ship with the client and sprite regions never overlap", () => {
	const ends = new Map<string, number>();
	let n = 0;
	for (const [pack, takes] of Object.values(clips)) {
		for (const [offset, duration] of takes) {
			assert.ok(offset > (ends.get(pack) ?? 0) + 0.06);
			assert.ok(duration > 0.08);
			ends.set(pack, offset + duration);
			n++;
		}
	}
	assert.equal(n, 75);
	assert.equal(ends.size, 4);
	assert.equal(Object.keys(tracks).length, 10);
	for (const file of [...Object.keys(tracks), ...ends.keys()])
		assert.ok(statSync("resources/audio/" + file + ".mp3").size > 100000, file);
});

test("rapid attacks are counted once per time window without starving escalation", () => {
	const d = new Director(0);
	for (let i = 0; i < 120; i++) d.event("war", i / 10);
	assert.equal(d.update(13, 1200, 0, false), "war");
});
