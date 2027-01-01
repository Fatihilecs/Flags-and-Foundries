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
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {setTimeout as delay} from "node:timers/promises";

// Tap the output of the real Web Audio graph in the isolated test tab only.
// No sound APIs are replaced with mocks and no microphone access is required.
function observe() {
	const audit = (window.audit = {media: [], events: [], regions: [], invalid: []});
	const connect = AudioNode.prototype.connect;
	AudioNode.prototype.connect = function (...args) {
		if (args[0] instanceof AudioDestinationNode && this instanceof DynamicsCompressorNode) {
			audit.ctx = this.context;
			audit.analyser = audit.ctx.createAnalyser();
			connect.call(this, audit.analyser);
		}
		return connect.apply(this, args);
	};
	const create = AudioContext.prototype.createMediaElementSource;
	AudioContext.prototype.createMediaElementSource = function (media) {
		audit.media.push(media);
		media.addEventListener("playing", () => audit.events.push(["playing", media.src.split("/").pop()]));
		media.addEventListener("error", () => audit.invalid.push([media.src, media.error?.message]));
		return create.call(this, media);
	};
	const play = AudioBufferSourceNode.prototype.start;
	AudioBufferSourceNode.prototype.start = function (...args) {
		audit.regions.push([this.buffer.duration, ...args]);
		return play.apply(this, args);
	};
	audit.running = (name) =>
		audit.media.some((el) => !el.paused && el.currentTime > 0.15 && el.src.endsWith("/" + name + ".mp3"));
	audit.level = () => {
		if (!audit.analyser) return 0;
		const samples = new Float32Array(audit.analyser.fftSize);
		audit.analyser.getFloatTimeDomainData(samples);
		return Math.max(...samples.map(Math.abs));
	};
}
export async function auditAudio({send, js, until, tap, set, viewport}) {
	await send("Page.enable");
	await send("Page.addScriptToEvaluateOnNewDocument", {source: "(" + observe.toString() + ")()"});
	const take = async (path) => {
		if (process.env.AUDIO_REPORT)
			await writeFile(
				process.env.AUDIO_REPORT + "/" + path + ".png",
				Buffer.from((await send("Page.captureScreenshot", {format: "png"})).data, "base64"),
			);
	};
	const check = async () => {
		await until("btnStartSingleplayer.offsetWidth>0");
		assert.equal(await js("audit.media.length"), 0);
		assert.equal(
			await js("performance.getEntriesByType('resource').filter(r=>r.name.includes('/audio/')).length"),
			0,
		);
		await tap("#prefs");
		await tap("#soundSettings summary");
		await until("audit.running('menu') && audit.level()>.001");
		console.log("OK  silent startup, real output after tap", await js("audit.events"));
		assert.equal(await js("audit.media.length"), 2);
		const rate = await js(`(async()=>{
			const a = audit.ctx.currentTime, t = performance.now();
			await new Promise(resolve=>setTimeout(resolve,1500));
			return (audit.ctx.currentTime-a) * 1000 / (performance.now()-t);
		})()`);
		console.log("Audio clock / wall clock", rate);
		assert.ok(rate > 0.84 && rate < 1.16, "Browser requires a real-time audio sink");
		assert.equal(await js("soundtrack.options.length"), 11);
		await js("document.getElementById('soundSettings').scrollIntoView({block:'start'})");
		await delay(320);
		await take("portrait");
		assert.equal(
			await js("menu.scrollLeft===0 && menu.scrollTop===0 && closeSetup.getBoundingClientRect().top>=0"),
			true,
		);
		await set("volume-ambient", "31");
		await set("volume-combat", "59");
		await set("volume-ui", "22");
		await set("volume-music", "0");
		await until("audit.media.every(m=>m.paused)");
		await until("audit.level()<.0001");
		await set("volume-music", "47");
		await until("audit.running('menu')");
		for (const song of await js("[...soundtrack.options].slice(1).map(o=>o.value)")) {
			await set("soundtrack", song);
			await until("audit.running(" + JSON.stringify(song) + ") && audit.media.filter(m=>!m.paused).length===1 && audit.level()>.001");
		}
		assert.deepEqual(await js("audit.invalid"), []);
		console.log("OK  all ten scores decoded and metered individually");
		await set("soundtrack", "war");
		await until("audit.running('war')");
		await until("audit.media.filter(m=>!m.paused).length===1");
		assert.equal(await js("audit.media.filter(m=>!m.paused).length"), 1);
		await set("soundtrack", "peace");
		await set("soundtrack", "victory");
		await set("soundtrack", "defeat");
		await set("soundtrack", "");
		await until("audit.running('menu') && audit.media.filter(m=>!m.paused).length===1");
		await set("volume-master", "0");
		await until("audit.ctx.state==='suspended' && audit.media.every(m=>m.paused)");
		await set("volume-master", "77");
		await until("audit.running('menu') && audit.level()>.001");
		await viewport(844, 390);
		await js("soundSettings.scrollIntoView({block:'start'})");
		await delay(400);
		await take("landscape");
		assert.equal(await js("closeSetup.getBoundingClientRect().top>=0"),true);
		assert.equal(
			await js(
				"[...soundSettings.querySelectorAll('input,select')].every(e=>e.getBoundingClientRect().right<=innerWidth)",
			),
			true,
		);
		await tap("#closeSetup");
		const {targetInfo} = await send("Target.getTargetInfo");
		const other = await send("Target.createTarget", {url:"about:blank",browserContextId:targetInfo.browserContextId}, null);
		try {
			await send("Target.activateTarget", {targetId:other.targetId}, null);
			await until("document.hidden && audit.ctx.state==='suspended' && audit.media.every(m=>m.paused)");
		} finally {
			await send("Target.closeTarget", {targetId:other.targetId}, null);
			await send("Target.activateTarget", {targetId:targetInfo.targetId}, null);
		}
		await until("!document.hidden && audit.running('menu') && audit.level()>.001");
		console.log("OK  background suspension and foreground recovery");
		await tap("#toggleSound");
		await until("audit.ctx.state==='suspended' && audit.media.every(m=>m.paused)");
		console.log("OK  master and channel sliders, pin, rapid switches, mute", await js("audit.events"));
		await send("Page.reload");
		await delay(1000);
		await until("document.querySelector('#toggleSound')?.getAttribute('aria-pressed')==='false'");
		await tap("#prefs");
		await tap("#soundSettings summary");
		assert.equal(await js("audit.media.length"), 0);
		assert.deepEqual(
			await js("[...soundSettings.querySelectorAll('input')].map(e=>e.valueAsNumber)"),
			[77, 47, 59, 31, 22],
		);
		await tap("#soundSettings button");
		await until("audit.running('menu') && audit.level()>.001");
		await tap("#soundSettings summary");
		await tap("#closeSetup");
		await viewport(320, 568);
		console.log("OK  mute and all five sliders persist, reset re-enables playback");
	};
	return {
		check,
		async match() {
			await until("audit.running('opening') && audit.level()>.001");
			await tap("#openSettings");
			await tap("#soundSettings summary");
			await js("soundSettings.scrollIntoView({block:'nearest'})");
			await delay(270);
			await take("in-game");
			assert.equal(
				await js("closeSettings.getBoundingClientRect().top>=SettingsPanel.getBoundingClientRect().top"),
				true,
			);
			await tap("#soundSettings summary");
			await tap("#closeSettings");
		},
		async finish() {
			await until("audit.running('menu') && audit.media.filter(m=>!m.paused).length===1");
			const played = await js("audit.regions");
			for (const offset of [0.086, 6.062, 4.158])
				assert.ok(
					played.some((region) => region[2] === offset),
					"region " + offset,
				);
			assert.ok(
				played.some(([bank, , start]) => bank > 35 && bank < 36.7 && start < 3),
				"attack played",
			);
			assert.ok(
				played.some(([bank, , start]) => bank > 25 && bank < 26 && start < 3),
				"order played",
			);
			assert.deepEqual(await js("audit.invalid"), []);
			console.log(
				"OK  Web Audio output, match transitions and",
				played.length,
				"real FX starts",
				await js("audit.events"),
			);
		},
	};
}
