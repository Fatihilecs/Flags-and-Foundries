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
import {medals, type Medal} from "../../game/strategy/Medals";
import type {Strategy} from "../../game/strategy/Strategy";
import {rules} from "../../game/strategy/Balance";
import {appearance, button, showDialog} from "./Interface";
import {captions, collectionTitle, locked, unlocked} from "./MedalText";
import {emblem} from "./MedalArt";

const key = "faf.medals.v1";
const earned = new Set<Medal>();
let bestSeconds = 0, bestSites = 0;
function read() {
	try {
		const saved = JSON.parse(localStorage.getItem(key) || "{}");
		for (const id of medals) if (saved.earned?.includes(id)) earned.add(id);
		bestSeconds = Math.max(bestSeconds, Number(saved.crown) || 0);
		bestSites = Math.max(bestSites, Number(saved.sites) || 0);
	} catch { /* The collection remains available for this session. */ }
}
read();
function persist() {
	read();
	try {
		localStorage.setItem(key, JSON.stringify({earned:[...earned], crown:bestSeconds, sites:bestSites}));
	} catch { /* Storage may be disabled. */ }
}
function showRoom() {
	read();
	const grid = document.createElement("div");
	grid.id = "medalGrid";
	for (const id of medals) {
		const card = document.createElement("article");
		const done = earned.has(id);
		const [name,goal] = captions[id];
		card.dataset["medal"] = id;
		card.className = done ? "won" : "locked";
		const progress = id === "crown" ? bestSeconds + "/60" : id === "foundry" ? bestSites + "/9" : "";
		card.innerHTML = emblem(id) + `<div><strong>${name}</strong><p>${goal}</p>
			<small>${done ? "✓ " + unlocked : locked + (progress ? " · " + progress : "")}</small></div>`;
		grid.append(card);
	}
	showDialog(collectionTitle + " · " + earned.size + "/" + medals.length,[grid]);
}
export function medalButton() {
	const open = button("", showRoom, "");
	open.id = "openMedals";
	open.title = collectionTitle;
	open.setAttribute("aria-label",collectionTitle);
	open.setAttribute("aria-haspopup","dialog");
	open.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M10 10L5 2H1L7 12M14 10L19 2H23L17 12M9 2L12 7L15 2"/><circle cx="12" cy="15" r="7"/><path fill="currentColor" stroke="none" d="M12 10L13.4 13.5L17 14L14 16L15 20L12 18L9 20L10 16L7 14L10.6 13.5Z"/></svg>';
	return open;
}
const toast = document.createElement("div");
toast.id = "medalToast";
toast.setAttribute("role","status");
toast.setAttribute("popover","manual");
toast.hidden = true;
document.body.append(toast);
const queue: Medal[] = [];
let timer = 0, consumed = 0;
function next() {
	const id = queue.shift();
	if (!id) return;
	toast.innerHTML = emblem(id) + `<div><small>${unlocked}</small><strong>${captions[id][0]}</strong></div>`;
	toast.hidden = false;
	toast.showPopover?.();
	if (appearance.motion) {
		toast.animate([
			{opacity:0,transform:"translateY(-24px) scale(.94)"},
			{opacity:1,transform:"none",offset:.13},
			{opacity:1,transform:"none",offset:.88},
			{opacity:0,transform:"translateY(-12px)"}
		],3000);
		toast.firstElementChild?.animate([
			{transform:"rotate(-24deg) scale(.4)"},
			{transform:"rotate(7deg) scale(1.16)",filter:"brightness(1.6)",offset:.64},
			{transform:"none",filter:"none"}
		],550);
	}
	timer = window.setTimeout(() => {
		toast.hidePopover?.();
		toast.hidden = true;
		timer = 0;
		next();
	},3000);
}
export function resetMedals() {
	clearTimeout(timer);
	timer = consumed = queue.length = 0;
	if (!toast.hidden) toast.hidePopover?.();
	toast.hidden = true;
}
export function collect(g: Strategy | undefined, flush = false) {
	const r = g?.medals;
	if (!g || !r) return;
	let changed = false;
	while (consumed < r.earned.length) {
		const id = r.earned[consumed++];
		if (earned.has(id) || !medals.includes(id)) continue;
		earned.add(id);
		queue.push(id);
		changed = true;
	}
	if (!timer && queue.length) next();
	const seconds = Math.floor(r.reign / rules.tps);
	if (seconds > bestSeconds) bestSeconds = seconds;
	if (r.sites > bestSites) bestSites = r.sites;
	if (changed || flush) persist();
}
export function matchAwards(g: Strategy | undefined) {
	const list = g?.medals?.earned;
	if (!list?.length) return [];
	const strip = document.createElement("div");
	strip.id = "matchAwards";
	for (const id of list) {
		if (!medals.includes(id)) continue;
		const item = document.createElement("span");
		item.innerHTML = emblem(id) + captions[id][0];
		strip.append(item);
	}
	return [strip];
}
