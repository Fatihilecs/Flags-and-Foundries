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
import {tr} from "../../i18n/Locale";
import {mixer} from "../../audio/Mixer";
import {mapDetails} from "../../renderer/MapDetails";
import {icon} from "./Icons";
import {blockInteraction} from "../UIEventResolver";

export function byId<T extends HTMLElement = HTMLElement>(id: string) {
	const node = document.getElementById(id);
	if (!node) throw new Error("Missing interface element: " + id);
	return node as T;
}

export function write(node: Element, text: string) {
	if (node.textContent !== text) node.textContent = text;
}

export function loadValues(key: string): Record<string, unknown> {
	try {
		const data: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
		if (data && typeof data === "object" && !Array.isArray(data)) return data as Record<string, unknown>;
	} catch {
		/* Session preferences can still be used. */
	}
	return {};
}

const preferenceKey = "ff.iii.appearance";
export const appearance = {
	dark: false,
	audio: true,
	motion: !matchMedia("(prefers-reduced-motion: reduce)").matches,
	dust: true,
};
const saved = loadValues(preferenceKey);
for (const key of Object.keys(appearance) as (keyof typeof appearance)[]) {
	const value = saved[key];
	if (typeof value === "boolean") appearance[key] = value;
}
export function syncSoundIcon() {
	const audible = appearance.audio && mixer.levels.master > 0;
	const sound = byId<HTMLButtonElement>("toggleSound");
	sound.setAttribute("aria-pressed", String(audible));
	sound.title = audible ? tr("Sesi kapat") : tr("Sesi aç");
	byId("soundIcon").innerHTML = icon(audible ? "sound" : "mute");
}

export function applyAppearance(save = true) {
	const root = document.documentElement;
	mapDetails.night = appearance.dark;
	mixer.setEnabled(appearance.audio);
	root.classList.toggle("night", appearance.dark);
	root.classList.toggle("still", !appearance.motion);
	root.classList.toggle("no-dust", !appearance.dust);
	document
		.querySelector('meta[name="theme-color"]')
		?.setAttribute("content", appearance.dark ? "#182630" : "#f3efdf");
	syncSoundIcon();
	if (save) {
		try {
			localStorage.setItem(preferenceKey, JSON.stringify(appearance));
		} catch {
			/* session only */
		}
	}
	window.dispatchEvent(new Event("appearancechange"));
}

mixer.install();

export function button(text: string, click: () => void, cls = "row") {
	const b = document.createElement("button");
	b.type = "button";
	b.textContent = text;
	b.className = cls;
	b.onclick = click;
	return b;
}

export function closeButton(click: () => void) {
	const b = button("", click, "");
	b.setAttribute("aria-label", tr("Kapat"));
	b.innerHTML = icon("close");
	return b;
}

export function paragraph(text: string) {
	const p = document.createElement("p");
	p.textContent = text;
	return p;
}

export function setFlag(img: HTMLImageElement, code?: string) {
	img.hidden = !code;
	if (code) img.src = "./atlas/flags/" + code + ".svg";
	else img.removeAttribute("src");
}

// Keep one active panel and its targeting state. Opening a different tool
// must cancel any previous command, including orders awaiting a map tap.
let current: (() => void) | undefined;
export function closeSurface() {
	const close = current;
	current = undefined;
	close?.();
}

export function showSurface(node: HTMLElement, close: () => void) {
	if (current !== close) {
		closeSurface();
		if (node.classList.contains("command-wheel")) mixer.play("wheel");
	}
	current = close;
	node.hidden = false;
	node.scrollTop = 0;
	if (appearance.motion && node.classList.contains("side-panel")) {
		node.getAnimations().forEach((a) => a.cancel());
		node.animate(
			[
				{opacity: 0, transform: "translateX(48px)"},
				{opacity: 1, transform: "none"},
			],
			{duration: 280, easing: "cubic-bezier(.2,.78,.25,1)"},
		);
	}
}

const modal = document.createElement("dialog");
modal.id = "modal";
modal.className = "ff-dialog";
modal.setAttribute("aria-labelledby", "modalTitle");
document.body.append(modal);
blockInteraction(modal);
export function dismissDialog() {
	modal.close();
}
export function showDialog(title: string, items: HTMLElement[], closeable = true) {
	const heading = document.createElement("h2");
	heading.id = "modalTitle";
	heading.textContent = title;
	if (closeable) heading.append(closeButton(dismissDialog));
	modal.oncancel = (e) => {
		if (!closeable) e.preventDefault();
	};
	modal.replaceChildren(heading, ...items);
	if (!modal.open) modal.showModal();
	modal.scrollTop = 0;
	if (appearance.motion)
		modal.animate(
			[
				{opacity: 0, transform: "translateY(28px)"},
				{opacity: 1, transform: "none"},
			],
			{duration: 250, easing: "ease-out"},
		);
	window.dispatchEvent(new Event("dialogchange"));
}
modal.onclose = () => window.dispatchEvent(new Event("dialogchange"));
document.addEventListener("keydown", (e) => {
	if (e.key === "Escape" && !document.querySelector("dialog[open]")) closeSurface();
});
document.addEventListener(
	"click",
	(event) => {
		const control = (event.target as Element).closest("button");
		if (!control || control.disabled || control.dataset["do"] === "sound") return;
		const id = control.id;
		if (["yes", "no", "confirmOrder", "recallTransport"].includes(id)) return;
		if (id === "launch") mixer.play("seal");
		else if (id === "prevCountry" || id === "nextCountry" || id === "randomCountry") mixer.play("flag");
		else if (id === "viewGlobe" || id === "findTerritory" || id === "nation") mixer.play("compass");
		else if (id.startsWith("close") || id === "wheelClose" || id === "cancelOrder") mixer.play("close");
		else if (["btnStartSingleplayer", "prefs", "openSettings", "worldNews", "economyBar"].includes(id)) mixer.play("page");
		else mixer.play("tap", .76);
	},
	true,
);

document.addEventListener("change", (e) => {
	const control = e.target;
	if (control instanceof HTMLSelectElement) mixer.play(control.id === "setup-nation" ? "flag" : "dial");
	if (control instanceof HTMLInputElement && control.type === "checkbox") mixer.play("activate");
	if (control instanceof HTMLInputElement && control.id === "sliderAttackHidden") mixer.play("dial");
}, true);

export function help() {
	showDialog(tr("Nasıl oynanır?"), [
		paragraph(
			tr("Gerçek ülkelerde bir devlet seç. Serbest maçta ilk toprağını haritada boş bir kara parçasına dokunarak kur."),
		),
		paragraph(
			tr("Saldırı · Alttaki sürgüyle asker sayısını ayarla, komşu toprağa bir kez dokun. Uygun uzak kıyılara nakliye gemisi gönderilir."),
		),
		paragraph(
			tr("İnşaat · Kendi toprağına dokun, yapıyı seç ve konumu onayla. Yapıya yeniden dokunarak yönetebilirsin."),
		),
		paragraph(tr("Diplomasi · Rakibe sağ tıkla veya basılı tut. Gelen teklifi sol alttan yanıtla.")),
		paragraph(tr("Harita · Sürükleyerek gezin. İki parmakla veya tekerlekle yakınlaş. Hedef simgesi ülkene döner.")),
		button(tr("Tamam"), dismissDialog, "row hot"),
	]);
}

export function burst(x: number, y: number) {
	if (!appearance.motion || !appearance.dust || document.hidden) return;
	const hud = byId("GameHudContainer");
	for (let i = 0; i < 13; i++) {
		const dot = document.createElement("span");
		dot.className = "burst";
		Object.assign(dot.style, {
			left: String(x) + "px",
			top: String(y) + "px",
			background: i % 2 ? "#fff1ba" : "#f85b25",
		});
		hud.append(dot);
		const r = 15 + Math.random() * 21;
		const move =
			"translate(" + String(Math.cos(i * 2.4) * r) + "px," + String(Math.sin(i * 2.4) * r - 9) + "px) scale(.25)";
		const animation = dot.animate(
			[
				{opacity: 1, transform: "none"},
				{opacity: 0, transform: move},
			],
			{duration: 590, easing: "ease-out"},
		);
		animation.onfinish = animation.oncancel = () => dot.remove();
	}
}
