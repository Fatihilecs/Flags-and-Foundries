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
async function shot(name) {
	if (process.env.SHOTS) writeFileSync(process.env.SHOTS+"/"+name+".png",Buffer.from((await send("Page.captureScreenshot")).data,"base64"));
}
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
	await viewport(320, 568);
	await send("Page.navigate", {url: origin + "/"});
	await until(
		"document.querySelector('#btnStartSingleplayer')?.offsetWidth>0 && document.readyState==='complete'",
	);
	await viewport(568,320);
	await tap("#openMedals");
	await until("document.querySelectorAll('#medalGrid .locked').length===12");
	assert.equal(await js("new Set([...medalGrid.querySelectorAll('svg')].map(e=>e.outerHTML)).size"),12);
	assert.equal(await js("modal.scrollWidth<=modal.clientWidth"),true);
	await delay(450);
	await shot("cabinet");
	await tap("#modalTitle button");
	await viewport(1280,800,false);
	await set("playerNameInput","Deneme");
	await setup();
	await tap("#custom");
	await set("setup-gold","3000000");
	await delay(650);
	await js("launch.click()");
	await delay(900);
	console.log(await js("[lobbyError.innerText,launch.disabled,gameClock.textContent]"));
	await until("gameClock.textContent!=='00:00' && !economyBar.disabled && cityLabels.width>1");
	await js(`new MutationObserver(()=>{if(!medalToast.hidden) window.awardInfo=[medalToast.innerText,medalToast.getAnimations().length,medalToast.offsetWidth]}).observe(medalToast,{attributes:true,attributeFilter:['hidden']})`);
	await point(640,400);
	await tap("#wheelOptions [aria-label^='Fabrika']");
	await tap("#confirmOrder");
	await until("window.awardInfo?.[0].includes('İlk Kıvılcım')");
	console.log(await js("awardInfo"));
	assert.ok(await js("awardInfo[1]>0 && awardInfo[2]>0"));
	await delay(400);
	await shot("unlock");
	await until("medalToast.hidden");
	await send("Page.reload");
	await until("document.getElementById('openMedals')?.offsetWidth && document.readyState==='complete'");
	await tap("#openMedals");
	await until("document.querySelector('[data-medal=spark].won')");
	await delay(500);
	await shot("collection");
	console.log("OK  12 medals, distinct SVG emblems, mobile layout, real factory unlock, animation and reload");
	assert.deepEqual(errors,[]);
} finally {
	if (browserContextId) await send("Target.disposeBrowserContext", {browserContextId}, null).catch(() => {});
	socket.close();
}
