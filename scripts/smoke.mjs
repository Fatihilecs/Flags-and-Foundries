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
		}, 120000);
		pending.set(id, {resolve, reject, timer});
		socket.send(JSON.stringify({id, method, params, sessionId: target ?? undefined}));
	});
}
async function js(expression) {
	const value = await send("Runtime.evaluate", {expression, returnByValue: true, awaitPromise: true, userGesture:true});
	if (value.exceptionDetails) throw new Error(value.exceptionDetails.exception?.description ?? expression);
	return value.result.value;
}
async function until(condition) {
	const deadline = Date.now() + 120000;
	while (Date.now() < deadline) {
		assert.deepEqual(errors, []);
		if (await js(condition)) return;
		await delay(120);
	}
	throw Error("Timeout waiting for " + condition + "\n" + (await js("document.body.innerText.slice(-320)")));
}
async function viewport(width, height, mobile = false) {
	await send("Emulation.setDeviceMetricsOverride", {width, height, deviceScaleFactor: 1, mobile});
	await send("Emulation.setTouchEmulationEnabled", {enabled: true, maxTouchPoints: 2});
	await delay(210);
}
async function point(x,y){
 const click={x,y,button:"left",clickCount:1};
 await send("Input.dispatchMouseEvent",{...click,type:"mousePressed"});
 await send("Input.dispatchMouseEvent",{...click,type:"mouseReleased"});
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
 const external=[];
 socket.addEventListener("message",({data})=>{
  const e=JSON.parse(data);
  if(e.method==="Network.requestWillBeSent" && /^https?:/.test(e.params.request.url) && !e.params.request.url.startsWith(origin+"/")) external.push(e.params.request.url);
 });
 await viewport(1280,720);
 await send("Page.navigate",{url:origin+"/index.html"});
 await until("document.readyState==='complete' && document.querySelector('#btnStartSingleplayer')?.offsetWidth");
 console.log(await js("[document.title,innerWidth,innerHeight,location.href,document.body?.innerText.slice(0,130)]"));
 await until("document.querySelector('#btnStartSingleplayer')?.offsetWidth");
 assert.equal(await js("typeof require"),"undefined");
 await js("localStorage.setItem('qaPersistence','yes')");
 await send("Page.reload");await delay(1500);
 await until("document.querySelector('#btnStartSingleplayer')?.offsetWidth");
 assert.equal(await js("localStorage.getItem('qaPersistence')"),"yes");
 await js("localStorage.removeItem('qaPersistence')");
 await tap("#prefs");await until("!sheet.inert");await tap("#closeSetup");
 await tap("[data-do=more]");
 await until("document.querySelector('dialog[open] a')?.href.includes('Fatihilecs')");
 await send("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
 await send("Input.dispatchKeyEvent",{type:"keyUp",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
 await until("!document.querySelector('dialog[open]')");
 console.log("OK menu, sandbox, persistence, keyboard");
 await js(`(async()=>{
   const clip=window.qaClip=new Audio("/audio/peace.mp3");
   clip.muted=true;
   await clip.play();
   clip.currentTime=clip.duration*.75;
 })()`);
 await until("!qaClip.error && !qaClip.seeking && qaClip.currentTime>qaClip.duration*.75+.15");
 console.log("OK MP3 playback after 75% seek", await js("[qaClip.currentTime,qaClip.duration]"));
 await js("qaClip.pause();qaClip.removeAttribute('src');qaClip.load();delete window.qaClip");

 const fs=await import("node:fs");
 async function capture(name){
  if (process.env.SKIP_SCREENSHOTS) return;
  await delay(700);
  const shot=await send("Page.captureScreenshot",{format:"png"});
  fs.writeFileSync("build/"+name+".png",Buffer.from(shot.data,"base64"));
 }
 await capture("menu");
 for(const [name,w,h] of [["Europe",1024,768],["World",1280,720]]){
  await viewport(w,h);
  await setup();
  if(name==="World"){
   await set("setup-map","zBgFOr");
   await until("document.getElementById('setup-nation').options.length>150");
  }
  await tap("#fast");
  await tap("#launch");
  await until("gameClock.textContent!=='00:00' && !economyBar.disabled && gameCanvas.width>1 && nationFlag.src.endsWith('/tr.svg')");
  await delay(1500);
  await js("Promise.all([statusBar,command].flatMap(e=>e.getAnimations()).filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))).then(()=>true)");
  await capture(name);
  console.log(await js("[innerWidth,innerHeight,...[statusBar,command].map(e=>JSON.stringify(e.getBoundingClientRect()))]"));
  await checkHUD();
  await tap("#openSettings");
  await until("!SettingsPanel.hidden");
  await tap("#closeSettings");
  await until("SettingsPanel.hidden");
  await tap("#exitGame");
  await until("document.querySelector('#modal .danger')?.offsetWidth>0");
  await tap("#modal .danger");
  await until("btnStartSingleplayer.offsetWidth>0 && mill.childElementCount>0");
  console.log("OK",name,"WebGL, settings, back and menu return");
 }
 console.log("External requests",external);
 assert.deepEqual(external,[]);
 assert.deepEqual(errors,[]);
}finally{

 if(browserContextId)await send("Target.disposeBrowserContext",{browserContextId},null).catch(()=>{});
 socket.close();
}
