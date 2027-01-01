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
import {writeFileSync} from "node:fs";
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
try {
	({browserContextId} = await send("Target.createBrowserContext", {disposeOnDetach: true}));
	const {targetId} = await send("Target.createTarget", {url: "about:blank", browserContextId});
	({sessionId} = await send("Target.attachToTarget", {targetId, flatten: true}));
	await send("Runtime.enable");
	await send("Network.enable");
	await send("Page.enable");
	const lang = process.env.BENCH_LANG || "tr";
	const prefs = JSON.stringify({meter: 2, fps: Number(process.env.BENCH_CAP || 0)});
	const width = Number(process.env.BENCH_WIDTH || 844),
		height = Number(process.env.BENCH_HEIGHT || 390);
	const folder = process.env.BENCH_DIR;
	await send("Page.addScriptToEvaluateOnNewDocument", {
		source:
			"localStorage.setItem('faf.language.v1'," +
			JSON.stringify(lang) +
			");" +
			"localStorage.setItem('wf.graphics1'," +
			JSON.stringify(prefs) +
			");" +
			"Object.defineProperty(navigator,'clipboard',{value:{writeText:async data=>{window.copied=data}}});",
	});
	async function capture(label) {
		if (!folder) return;
		const {data} = await send("Page.captureScreenshot", {format: "png"});
		writeFileSync(folder + "/" + label + ".png", Buffer.from(data, "base64"));
	}
	await viewport(width, height);
	await send("Page.navigate", {url: origin + "/"});
	await until(
		"document.querySelector('#btnStartSingleplayer')?.offsetWidth>0 && document.readyState==='complete'",
	);
	await tap("#prefs");
	await until("document.querySelector('#benchmark')?.offsetWidth>0");
	await capture("options");
	await tap("#benchmark");
	await until("document.querySelector('#beginBenchmark')?.offsetWidth");
	await capture("intro");
	const saved = await js("localStorage.getItem('wf.graphics1')");
	// Cancel while loading and make sure the late map cannot open a game.
	await js("beginBenchmark.click();cancelBenchmark.click()");
	await delay(1750);
	assert.equal(await js("!!document.querySelector('#benchmarkRun')"), false);
	await tap("#benchmark");
	await tap("#beginBenchmark");
	await until("document.querySelector('#benchmarkRun')?.dataset.phase==='0'");
	await tap("#cancelBenchmark");
	await until("btnStartSingleplayer.offsetWidth>0 && !document.querySelector('#benchmarkRun')");
	console.log("cancelled during load and in game");
	await tap("#prefs");
	await tap("#benchmark");
	await tap("#beginBenchmark");
	for (let i = 0; i < 5; i++) {
		await until("document.querySelector('#benchmarkRun')?.dataset.phase===" + JSON.stringify(String(i)));
		await delay(2800);
		console.log("phase", i, await js("benchmarkRun.innerText.replaceAll('\\n',' ')"));
		// Capturing a WebGL canvas can stall presentation and distort the 1% low.
		if (process.env.BENCH_SHOTS && i >= 1 && i <= 3) await capture("phase" + i);
	}
	await until("document.querySelector('#benchmarkReport')?.offsetWidth");
	await delay(620);
	await capture("result");
	assert.ok(
		await js("modal.scrollWidth<=modal.clientWidth+1 && modal.getBoundingClientRect().bottom<=innerHeight+1"),
	);
	await tap("#copyBenchmark");
	await until("!!window.copied");
	const data = await js("JSON.parse(window.copied)");
	assert.equal(data.countries, 500);
	assert.equal(data.ships, 300);
	assert.equal(data.missiles, 18);
	assert.equal(data.phases.length, 5);
	assert.ok(data.graph.length === 60 && data.stats.duration >= 60000 && data.stats.duration < 64000);
	assert.ok(data.phases.every((p) => p.fps > 0));
	assert.ok(data.calls > 0 && data.objects > 0 && data.simulation >= 0 && data.ticks > 0);
	assert.equal(await js("localStorage.getItem('wf.graphics1')"), saved);
	assert.equal(await js("gameCanvas.getContext('webgl2').getError()"), 0);
	if (folder) writeFileSync(folder + "/report.json", JSON.stringify(data, null, 2));
	console.log("report", JSON.stringify({...data, graph: undefined, settings: undefined}));
	await capture("detail");
	await js("modal.close()");
	await tap("#prefs");
	await tap("#benchmark");
	await tap("#lastBenchmark");
	await until("document.querySelector('#benchmarkReport')?.offsetWidth");
	await js("modal.close()");
	assert.deepEqual(errors, []);
	console.log("Benchmark controls, cancellation, scenes, report, settings and WebGL OK");
} finally {
	if (browserContextId) await send("Target.disposeBrowserContext", {browserContextId}, null).catch(() => {});
	socket.close();
}
