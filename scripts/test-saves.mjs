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
	await send("Page.addScriptToEvaluateOnNewDocument", {
		source: `
		localStorage.setItem('faf.language.v1','tr');
		const start=window.setInterval,stop=window.clearInterval;
		window.setInterval=(fn,ms,...rest)=>{
			const id=start(fn,ms,...rest);
			if(ms===120000)window.auto={fn,id};
			return id;
		};
		window.clearInterval=id=>{if(window.auto?.id===id)window.auto=null;stop(id)};
	`,
	});
	const width = 740,
		height = 360,
		folder = process.env.BENCH_DIR;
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

	await capture("home");
	await tap("#btnStartSingleplayer");
	await until("!sheet.inert && !launch.disabled && document.getElementById('setup-nation').options.length>1");
	if (process.env.SAVE_WORLD) {
		await js(
			"const sel=document.getElementById('setup-map');sel.value='zBgFOr';sel.dispatchEvent(new Event('change'));true",
		);
		await until("!launch.disabled && document.getElementById('setup-nation').options.length>150");
	}
	await tap("#fast");
	await tap("#launch");
	await until("!economyBar.disabled && gameClock.innerText!=='00:00' && !!window.auto");
	console.log("running", await js("[countryStats.innerText,gameClock.innerText]"));
	await capture("hud");
	assert.equal(await js("countryStats.querySelectorAll('b').length"), 4);
	await js("sliderAttackHidden.value='723';sliderAttackHidden.dispatchEvent(new Event('input'));true");
	await tap("#openSettings");
	await capture("prefs");
	await tap("#autoSave");
	await until("!window.auto && localStorage.getItem('faf.autosave')==='off'");
	await tap("#autoSave");
	await until("!!window.auto");
	await tap("#saveGame");
	const records =
		"new Promise((resolve,reject)=>{const db=indexedDB.open('faf.matches');db.onsuccess=()=>{const q=db.result.transaction('summary').objectStore('summary').getAll();q.onsuccess=()=>{db.result.close();resolve(q.result)}}})";
	await until("(" + records + ").then(a=>a.length===1)");
	await tap("#closeSettings");
	await js("auto.fn()");
	await until("(" + records + ").then(a=>a.length===2)");
	const rows = await js(records);
	console.log(rows);
	await tap("#exitGame");
	await tap("#modal .danger");
	await until("btnStartSingleplayer.offsetWidth>0");
	await send("Page.reload");
	await until("document.querySelector('#loadGame')?.offsetWidth>0");
	await tap("#loadGame");
	await until("document.getElementById('load-manual')?.offsetWidth>0");
	await capture("list");
	await tap("#load-manual");
	await until("!economyBar.disabled && gameClock.innerText!=='00:00' && !!window.auto");
	await delay(1800);
	console.log("restored", await js("[countryStats.innerText,gameClock.innerText,nationFlag.src]"));
	await capture("restored");
	assert.equal(await js("sliderAttackHidden.value"), "723");
	assert.equal(rows[0].map, process.env.SAVE_WORLD ? "zBgFOr" : "N858Os");
	assert.equal(await js("gameCanvas.getContext('webgl2').getError()"), 0);
	await tap("#exitGame");
	await tap("#modal .hot");
	await until("btnStartSingleplayer.offsetWidth>0");
	await tap("#loadGame");
	await tap("#load-auto");
	await until("!economyBar.disabled && gameClock.innerText!=='00:00' && !!window.auto");
	assert.deepEqual(errors, []);
	console.log("Manual save, reload, autosave, preferences, save and exit and WebGL OK");
} finally {
	if (browserContextId) await send("Target.disposeBrowserContext", {browserContextId}, null).catch(() => {});
	socket.close();
}
