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
// Run against a local build and a dedicated Chrome/Chromium with remote
// debugging enabled. Node 22+, CDP_PORT=9333 PORT=8080 npm run test:ui.
// Tests use an isolated browser context and never touch other tabs or saves.
import assert from "node:assert/strict";
import {setTimeout as delay} from "node:timers/promises";

const origin = "http://127.0.0.1:" + Number(process.env.PORT || 8080);
const debuggerUrl = "http://127.0.0.1:" + Number(process.env.CDP_PORT || 9333);
const {webSocketDebuggerUrl} = await (await fetch(debuggerUrl + "/json/version")).json();
const socket = new WebSocket(webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
	socket.onopen = resolve;
	socket.onerror = reject;
});
const pending = new Map(),
	errors = [];
let serial = 0,
	sessionId,
	browserContextId;
socket.onmessage = ({data}) => {
	const {id, result, error, method, params, sessionId: source} = JSON.parse(data);
	if (id) {
		const task = pending.get(id);
		if (!task) return;
		pending.delete(id);
		clearTimeout(task.timer);
		if (error) task.reject(new Error(error.message));
		else task.resolve(result);
		return;
	}
	if (!sessionId || source !== sessionId) return;
	if (method === "Runtime.exceptionThrown")
		errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
	if (method === "Runtime.consoleAPICalled" && params.type === "error")
		errors.push(params.args.map((a) => a.value ?? a.description).join(" "));
	if (method === "Network.responseReceived" && params.response.status >= 400)
		errors.push(params.response.status + " " + params.response.url);
};
function send(method, params = {}, target = sessionId) {
	return new Promise((resolve, reject) => {
		const id = ++serial;
		const timer = setTimeout(() => {
			pending.delete(id);
			reject(new Error("CDP timeout " + method));
		}, 60000);
		pending.set(id, {resolve, reject, timer});
		socket.send(JSON.stringify({id, method, params, sessionId: target ?? undefined}));
	});
}
async function js(expression) {
	const value = await send("Runtime.evaluate", {expression, returnByValue: true, awaitPromise: true});
	if (value.exceptionDetails) throw new Error(value.exceptionDetails.exception?.description ?? expression);
	return value.result.value;
}
async function until(condition) {
	const deadline = Date.now() + 45000;
	while (Date.now() < deadline) {
		assert.deepEqual(errors, []);
		if (await js(condition)) return;
		await delay(120);
	}
	throw Error("Timeout waiting for " + condition + "\n" + (await js("document.body.innerText.slice(-320)")));
}
async function viewport(width, height, mobile = true) {
	await send("Emulation.setDeviceMetricsOverride", {width, height, deviceScaleFactor: 1, mobile});
	await send("Emulation.setTouchEmulationEnabled", {enabled: true, maxTouchPoints: 2});
	await delay(210);
}
async function point(x, y, hold = 55) {
	// A compositor acknowledgement can arrive after the long-press threshold
	// on software GL. Schedule a short release without waiting for that frame.
	const start = send("Input.dispatchTouchEvent", {type: "touchStart", touchPoints: [{id: 0, x, y}]});
	if (hold > 480) await start;
	await delay(hold);
	await Promise.all([start, send("Input.dispatchTouchEvent", {type: "touchEnd", touchPoints: []})]);
	await delay(150);
}
async function tap(selector) {
	if (process.env.VERBOSE) console.log("tap", selector);
	const element = "document.querySelector(" + JSON.stringify(selector) + ")";
	await until(element + "?.offsetWidth && !" + element + ".disabled");
	const [x, y, hit] = await js(`(async()=>{
		const e=${element};
		e.scrollIntoView({block:"nearest",inline:"nearest"});
		const transitions=[];
		for(let p=e;p;p=p.parentElement)for(const a of p.getAnimations()){
			if(a.effect.getTiming().iterations!==Infinity)transitions.push(a.finished.catch(()=>{}));
		}
		await Promise.all(transitions);
		const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
		return [x,y,e.contains(document.elementFromPoint(x,y))];
	})()`);
	assert.ok(hit, "Control obscured: " + selector);
	await point(x, y);
}
async function set(id, value) {
	await js(`(()=>{const e=document.getElementById(${JSON.stringify(id)});e.value=${JSON.stringify(value)};
		for(const name of ["input","change"])e.dispatchEvent(new Event(name,{bubbles:true}));})()`);
}
async function checkHUD() {
	await until("document.querySelector('#GameHudContainer')?.offsetWidth>0");
	const violations =
		await js(`[...document.querySelectorAll('#statusBar>*,#mapTools,#zoomTools,#command,#worldNews,#offer,.command-wheel,.side-panel')]
	.filter(e=>e.offsetWidth).filter(e=>{const r=e.getBoundingClientRect();return r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5;}).map(e=>e.id)`);
	assert.deepEqual(violations, []);
	assert.equal(await js("mill.childElementCount"), 0);
	assert.equal(await js("gameCanvas.getContext('webgl2').getError()"), 0);
	assert.equal(await js("gameCanvas.getContext('webgl2').isContextLost()"), false);
}
async function leave() {
	await tap("#statusBar .brand");
	await tap("#modal .danger");
	await until("btnStartSingleplayer.offsetWidth>0 && mill.childElementCount>0");
	assert.equal(await js("cityLabels.width"), 1);
}
async function setup() {
	await tap("#btnStartSingleplayer");
	await until("!sheet.inert && !launch.disabled && document.getElementById('setup-nation').options.length>1");
}
try {
	({browserContextId} = await send("Target.createBrowserContext", {disposeOnDetach: true}));
	const {targetId} = await send("Target.createTarget", {url: "about:blank", browserContextId});
	({sessionId} = await send("Target.attachToTarget", {targetId, flatten: true}));
	await send("Runtime.enable");
	await send("Network.enable");
	await send("Page.enable");
	await send("Page.addScriptToEvaluateOnNewDocument", {source: 'localStorage.setItem("faf.language.v1","tr")'});
	const audio = process.env.CHECK_AUDIO ?
		await (await import("./audio-audit.mjs")).auditAudio({send,js,until,tap,set,viewport}) : undefined;
	await viewport(320, 568);
	await send("Page.navigate", {url: origin + "/"});
	await until(
		"document.querySelector('#btnStartSingleplayer')?.offsetWidth>0 && document.readyState==='complete'",
	);
	await audio?.check();
	await set("playerNameInput", "F");
	assert.equal(await js("btnStartSingleplayer.disabled"), true);
	await set("playerNameInput", "Deneme");
	await tap("#prefs");
	await tap("[data-opt=motion]");
	await tap("[data-opt=dark]");
	await until("document.documentElement.classList.contains('night')");
	await tap("[data-opt=dark]");
	await tap("#closeSetup");
	await setup();
	await tap("#randomCountry");
	await until("document.getElementById('setup-nation').value!=='tr'");
	await set("setup-nation", "tr");
	await tap("#nextCountry");
	await tap("#prevCountry");
	await until("document.getElementById('setup-nation').value==='tr'");
	await tap("#custom");
	await set("setup-gold", "99999999");
	await tap("#launch");
	await until("lobbyError.innerText.includes('Altın') && lobbyError.getBoundingClientRect().bottom<=innerHeight");
	await set("setup-gold", "3000000");
	console.log("OK  name, preferences, scenario, country cycling and validation at 320×568");

	for (const [w, h] of [[1280, 720], [1366, 768], [1280, 800]]) {
		await viewport(w, h, false);
		await js("sheet.scrollTop=0");
		const gap = await js(`document.querySelector(".launch").getBoundingClientRect().top -
			document.querySelector("#advanced summary").getBoundingClientRect().bottom`);
		assert.ok(gap >= -0.5, `Last rule obscured at ${w}×${h} by ${-gap}px`);
	}
	console.log("OK  all custom match controls above launch at 720p, 768p and 800p");
	await tap("#launch");
	await until("gameClock.textContent!=='00:00' && !economyBar.disabled && cityLabels.width>1");
	await checkHUD();
	await audio?.match();
	await js(`(() => {
		window.mapTouches = [];
		let start;
		document.addEventListener("pointerdown", e => {
			if (e.target.id === "GameHudContainer") start = e.timeStamp;
		}, true);
		document.addEventListener("pointerup", e => {
			if (start === undefined) return;
			mapTouches.push([Math.round(e.timeStamp-start), Math.round(performance.now()-e.timeStamp)]);
			start = undefined;
		}, true);
	})()`);
	await point(640, 400);
	await tap("#wheelOptions [aria-label^='Şehir']");
	await tap("#confirmOrder");
	await until("dispatch.innerText.includes('Şehir hazır') || limit.textContent.includes('5.375.900')");
	await tap("#economyBar");
	await until("orderBody.innerText.includes('Şehir')");
	await tap("#cancelOrder");
	await set("sliderAttackHidden", "1000");
	await until("sliderAttackNumber.textContent==='%100' && committed.textContent===armyValue.textContent");
	const troops = "Number(armyValue.textContent.replaceAll('.',''))";
	const beforeHold = await js(troops);
	await point(228, 288, 740);
	await until("document.querySelector('#foreignWheel')?.offsetWidth>0");
	assert.ok(await js(troops) >= beforeHold, "A diplomacy hold must not send an attack");
	await tap("#foreignWheel button");
	await until("foreignCard.innerText.includes('Bulgaristan')");
	await tap("#foreignCard h2 button");
	await point(640, 400);
	await until("!orderWheel.hidden");
	const before = await js(troops);
	await point(228, 288);
	await until("orderWheel.hidden && " + troops + "<" + before);
	console.log("OK  real city completion, diplomacy hold, slider and border attack");

	for (const [w, h] of [
		[390, 844],
		[640, 360],
		[844, 390],
	]) {
		await viewport(w, h);
		await checkHUD();
		await tap("#openSettings");
		await tap("#closeSettings");
		await tap("#mapLayers");
		await tap("#closeLayers");
	}
	await tap("#mapLayers");
	await set("findPlace", "Ankara");
	await tap("#placeResults button");
	await until("mapLayerPanel.hidden");
	await leave();
	console.log("OK  phone rotations, layers, city search and menu return");

	await setup();
	await set("setup-mode", "free");
	await set("setup-bots", "5");
	await js("document.getElementById('setup-ban-city').checked=true");
	await tap("#launch");
	await until("spawnHint.offsetWidth>0 && economyBar.disabled");
	await checkHUD();
	await point(422, 195);
	await until("spawnHint.hidden && !economyBar.disabled && gameClock.textContent!=='00:00'");
	await tap("#findTerritory");
	await delay(900);
	await js("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))");
	await point(422, 195);
	if (process.env.VERBOSE) console.log("Map input [press duration, delivery delay] in ms", await js("mapTouches"));
	await until("!orderWheel.hidden");
	assert.equal(await js("wheelOptions.textContent.includes('Şehir')"), false);
	await tap("#wheelClose");
	await leave();
	console.log("OK  free spawn and banned structure in a second match");

	await viewport(390, 844);
	await setup();
	await set("setup-map", "zBgFOr");
	await set("setup-mode", "real");
	await until("document.getElementById('setup-nation').options.length>150");
	await tap("#fast");
	await tap("#launch");
	await until("gameClock.textContent!=='00:00' && !economyBar.disabled && civilizations.width>1");
	assert.equal(await js("nationFlag.src.endsWith('/tr.svg')"), true);
	await checkHUD();
	await leave();
	await audio?.finish();
	assert.deepEqual(errors, []);
	console.log("OK  world, quick start and WebGL across three matches");
} finally {
	if (browserContextId) await send("Target.disposeBrowserContext", {browserContextId}, null).catch(() => {});
	socket.close();
}
