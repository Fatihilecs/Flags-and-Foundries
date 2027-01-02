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
import {tr, locale, language} from "../../i18n/Locale";
import {getDefaultMapIds} from "../../map/MapRegistry";
import {getSetting} from "../../util/settings/UserSettingManager";
import {GameModeIds} from "../../network/protocol/util/GameTypeIds";
import {tryStartGame} from "../../game/GameLoader";
import {defaults, validateMatch, type Match, type Nation} from "../../game/strategy/Match";
import {buildings, weapons} from "../../game/strategy/Balance";
import {appearance, byId, loadValues, setFlag} from "../foundry/Interface";
import {count} from "../foundry/Readout";
import {MapPreview} from "../foundry/MapPreview";

export function setupMatch() {
	const maps = getDefaultMapIds();
	const form = byId<HTMLFormElement>("setup");
	const fields = byId("advanced");
	const scenario = byId("scenarioFields");
	const alert = byId("lobbyError");
	const key = "wf.match3";
	const values: Record<string, string> = {};
	for (const [k, v] of Object.entries(loadValues(key))) if (typeof v === "string") values[k] = v;
	const initialValues = new Map<HTMLInputElement | HTMLSelectElement, string>();
	function field<T extends HTMLSelectElement | HTMLInputElement>(
		el: T,
		id: string,
		title: string,
		parent: Element = fields,
	) {
		const label = document.createElement("label");
		label.textContent = title;
		el.id = "setup-" + id;
		label.id = el.id + "-label";
		label.append(el);
		parent.append(label);
		return el;
	}
	function select(id: string, title: string, options: [string, string][], initial: string) {
		const e = field(document.createElement("select"), id, title);
		for (const [v, l] of options) e.add(new Option(l, v));
		initialValues.set(e, initial);
		e.value = values[id] ?? initial;
		if (e.selectedIndex < 0) e.value = initial;
		return e;
	}
	function num(id: string, title: string, initial: number, min: number, max: number) {
		const el = field(document.createElement("input"), id, title);
		initialValues.set(el, String(initial));
		el.type = "number";
		el.inputMode = "numeric";
		el.min = String(min);
		el.max = String(max);
		el.value = values[id] ?? String(initial);
		return el;
	}
	function toggle(id: string, title: string, initial: boolean, parent?: Element) {
		const el = field(document.createElement("input"), id, title, parent);
		initialValues.set(el, String(initial));
		el.type = "checkbox";
		el.checked = (values[id] ?? String(initial)) === "true";
		return el;
	}
	const map = select(
		"map",
		tr("Harita"),
		maps.map(([id, m]) => [id, m.name === "Europe" ? tr("Avrupa") : m.name === "World" ? tr("Dünya") : m.name]),
		maps[0][0],
	);
	const mode = select(
		"mode",
		tr("Başlangıç"),
		[
			["free", tr("Serbest")],
			["real", tr("Gerçek ülkeler")],
		],
		"real",
	);
	scenario.append(byId("setup-map-label"), byId("setup-mode-label"));
	const nation = byId<HTMLSelectElement>("setup-nation");
	const bots = num("bots", tr("Bot sayısı"), 499, 1, 499);
	const difficulty = select(
		"difficulty",
		tr("Zorluk"),
		[
			["0", tr("Kolay")],
			["1", tr("Normal")],
			["2", tr("Zor")],
		],
		"1",
	);
	const gold = num("gold", tr("Altın"), 0, 0, 10000000),
		troops = num("troops", tr("Asker"), 1000, 1, 2100);
	const economy = select(
		"economy",
		tr("Ekonomi"),
		[0.5, 1, 2, 4].map((v) => [String(v), v.toLocaleString(locale) + "×"]),
		"1",
	);
	const speed = select(
		"speed",
		tr("Oyun hızı"),
		[0.5, 1, 1.5, 2].map((v) => [String(v), v.toLocaleString(locale) + "×"]),
		"1",
	);
	const teams = select(
		"teams",
		tr("Oyun biçimi"),
		[
			["0", tr("Bireysel")],
			...Array.from({length: 7}, (_, i): [string, string] => [String(i + 2), String(i + 2) + tr(" takım")]),
		],
		"0",
	);
	const victory = num("victory", tr("Zafer %"), 90, 51, 100);
	const diplomacy = toggle("diplomacy", tr("Diplomasi"), true),
		siege = toggle("siege", tr("Kuşatma"), false),
		nuclear = toggle("nuclear", tr("Nükleer silahlar"), true);
	const limits = document.createElement("details");
	const summary = document.createElement("summary");
	summary.textContent = tr("Yasaklı yapılar ve birimler");
	limits.append(summary);
	fields.append(limits);
	const banned = Object.entries({
		...buildings,
		...weapons,
		ship: {name: tr("Savaş gemisi")},
		transport: {name: tr("Nakliye")},
		trade: {name: tr("Ticaret gemisi")},
		train: {name: tr("Tren")},
	}).map(([k, v]) => toggle("ban-" + k, v.name, false, limits));
	const start = byId<HTMLButtonElement>("launch");
	const reset = byId<HTMLButtonElement>("resetMatch");
	const fast = byId<HTMLButtonElement>("fast"),
		custom = byId<HTMLButtonElement>("custom");
	const prev = byId<HTMLButtonElement>("prevCountry"),
		next = byId<HTMLButtonElement>("nextCountry"),
		random = byId<HTMLButtonElement>("randomCountry");
	random.title = tr("Rastgele ülke");
	const choice = byId("choice"),
		flag = byId<HTMLImageElement>("teamFlag");
	const previewCanvas = byId<HTMLCanvasElement>("preview");
	const ruleArea = byId("rules");
	const preset = byId("preset");
	byId("presetGold").textContent = defaults.gold.toLocaleString(locale);
	byId("presetTroops").textContent = defaults.troops.toLocaleString(locale);
	byId("presetSpeed").textContent = String(defaults.speed) + "×";
	let roster: Nation[] = [],
		loading = false,
		serial = 0;
	let preview: MapPreview | undefined;
	let customMode = false;
	let simulationOrder: Nation[] = [];
	let rolled = false;
	let country = values["nation"] || "tr";
	let request: AbortController | undefined;
	function draw() {
		const real = mode.value === "real";
		setFlag(flag, real ? roster[nation.selectedIndex]?.code : undefined);
		preview?.draw(real ? nation.selectedIndex : -1, appearance.dark);
	}
	window.addEventListener("appearancechange", () => {
		if (!form.hidden) draw();
	});
	function syncMode() {
		const real = mode.value === "real";
		choice.hidden = !real;
		random.disabled = !real || roster.length < 2;
		nation.disabled = prev.disabled = next.disabled = !roster.length || !real;
		bots.disabled = real;
		byId("setup-bots-label").hidden = real;
		start.disabled = loading || (real && !roster.length);
		alert.textContent = real && !roster.length ? tr("Ülkeler yükleniyor…") : "";
		draw();
	}
	async function updateMap() {
		rolled = false;
		request?.abort();
		const token = ++serial;
		const controller = (request = new AbortController());
		roster = [];
		preview?.dispose();
		preview = undefined;
		nation.replaceChildren();
		syncMode();
		try {
			const response = await fetch("./atlas/" + map.value + ".nations.json", {signal: controller.signal});
			if (!response.ok) throw new Error("Missing countries");
			const data: unknown = await response.json();
			if (token !== serial) return;
			if (
				!Array.isArray(data) ||
				data.length < 2 ||
				data.length > 500 ||
				!data.every(
					(item: Nation) =>
						item &&
						typeof item.name === "string" &&
						typeof item.code === "string" &&
						Array.isArray(item.runs) &&
						item.runs.length % 2 === 0,
				)
			)
				throw new Error("Invalid countries");
			// The presentation language must not affect team or bot assignment.
   simulationOrder = (data as Nation[]).sort((a,b)=>a.name.localeCompare(b.name,"tr"));
   roster = simulationOrder.slice();
   if (language !== "tr" && typeof Intl.DisplayNames === "function") {
    const names = new Intl.DisplayNames([locale], {type:"region",fallback:"none"});
    for (const item of roster) {
     if (/^[a-z]{2}$/i.test(item.code)) item.name=names.of(item.code.toUpperCase()) ?? item.name;
    }
   }
   const collator=new Intl.Collator(locale);
   roster.sort((a,b)=>collator.compare(a.name,b.name));
			nation.replaceChildren(...roster.map((p) => new Option(p.name, p.code)));
			nation.value = country;
			if (nation.selectedIndex < 0) nation.value = "tr";
			if (nation.selectedIndex < 0) nation.selectedIndex = 0;
			preview = new MapPreview(previewCanvas, map.value, roster);
			syncMode();
		} catch {
			if (token !== serial) return;
			if (mode.value === "real") {
				alert.textContent = tr("Ülkeler yüklenemedi. ");
				const retry = document.createElement("button");
				retry.type = "button";
				retry.textContent = tr("Tekrar dene");
				retry.onclick = updateMap;
				alert.append(retry);
			}
		}
	}
	function cycle(step: number, dice = false) {
		rolled = dice;
		if (!roster.length) return;
		nation.selectedIndex = (nation.selectedIndex + step + roster.length) % roster.length;
		country = nation.value;
		draw();
	}
	nation.onchange = () => cycle(0);
	prev.onclick = () => cycle(-1);
	next.onclick = () => cycle(1);
	random.onclick = () => cycle(1 + Math.floor(Math.random() * (roster.length - 1)), true);
	map.onchange = updateMap;
	mode.onchange = () => {
		if (mode.value === "real" && !roster.length) void updateMap();
		else syncMode();
	};

	function chooseTab(isCustom: boolean) {
		clearValidation();
		const animate = customMode !== isCustom && appearance.motion && !form.hidden;
		const before = animate ? ruleArea.getBoundingClientRect().height : 0;
		customMode = isCustom;
		preset.hidden = isCustom;
		fields.hidden = reset.hidden = !isCustom;
		custom.setAttribute("aria-pressed", String(isCustom));
		fast.setAttribute("aria-pressed", String(!isCustom));
		if (roster.length || mode.value === "free") alert.textContent = "";
		if (!animate) return;
		ruleArea.getAnimations().forEach((a) => a.cancel());
		const timing = {duration: 315, easing: "cubic-bezier(.2,.78,.25,1)"};
		ruleArea.animate(
			[{height: String(before) + "px"}, {height: String(ruleArea.getBoundingClientRect().height) + "px"}],
			timing,
		);
		(isCustom ? fields : preset).animate(
			[
				{opacity: 0, transform: "translateX(" + (isCustom ? "29" : "-29") + "px)"},
				{opacity: 1, transform: "none"},
			],
			timing,
		);
	}
	custom.onclick = () => chooseTab(true);
	fast.onclick = () => chooseTab(false);
	reset.onclick = () => {
		for (const [el, initial] of initialValues) {
			if (el instanceof HTMLInputElement && el.type === "checkbox") el.checked = initial === "true";
			else el.value = initial;
		}
		clearValidation();
		country = "tr";
		limits.open = false;
		try {
			localStorage.removeItem(key);
		} catch {
			/* session only */
		}
		void updateMap();
	};

	function clearValidation() {
		const invalid = form.querySelector("[aria-invalid=true]");
		if (invalid) {
			invalid.removeAttribute("aria-invalid");
			invalid.removeAttribute("aria-describedby");
			alert.textContent = "";
		}
	}
	form.addEventListener("input", clearValidation);
	function setLoading(busy: boolean) {
		loading = busy;
		form.inert = busy;
		start.textContent = busy ? tr("Yükleniyor…") : tr("Maçı başlat");
		byId<HTMLButtonElement>("closeSetup").disabled = busy;
	}
	form.onsubmit = (e) => {
		e.preventDefault();
		if (loading || start.disabled) return;
		const real = mode.value === "real";
		const nations = real
			? [...simulationOrder].sort((a, b) => Number(b.code === nation.value) - Number(a.code === nation.value))
			: [];
		if (real && (!nations.length || nations[0].code !== nation.value)) {
			alert.textContent = tr("Yöneteceğin ülkeyi seç.");
			return;
		}
		const m: Match = {
			...(customMode
				? {
						difficulty: +difficulty.value,
						gold: +gold.value,
						troops: +troops.value,
						economy: +economy.value,
						speed: +speed.value,
						teams: +teams.value,
						victory: +victory.value,
						diplomacy: diplomacy.checked,
						siege: siege.checked,
						nuclear: nuclear.checked,
						banned: banned.filter((el) => el.checked).map((el) => el.id.slice(10)),
					}
				: defaults),
			nations,
			randomCountry: real && rolled,
			bots: real ? nations.length - 1 : customMode ? +bots.value : defaults.bots,
		};
		const invalid =
			customMode && [gold, troops, victory, bots].find((el) => !el.disabled && (!el.value || !el.validity.valid));
		if (invalid) {
			clearValidation();
			alert.textContent = tr("{0} için {1}–{2} arasında tam sayı gir.", byId(invalid.id + "-label").textContent ?? tr("Değer"), count(+invalid.min), count(+invalid.max));
			invalid.setAttribute("aria-invalid", "true");
			invalid.setAttribute("aria-describedby", "lobbyError");
			invalid.focus();
			return;
		}
		const error = validateMatch(m);
		if (error) {
			alert.textContent = error;
			return;
		}
		for (const el of initialValues.keys()) {
			if (!customMode && el !== mode && el !== map) continue;
			values[el.id.slice(6)] =
				el instanceof HTMLInputElement && el.type === "checkbox" ? String(el.checked) : el.value;
		}
		values["nation"] = country;
		try {
			localStorage.setItem(key, JSON.stringify(values));
		} catch {
			/* session only */
		}
		alert.textContent = "";
		setLoading(true);
		const seed = crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;
		requestAnimationFrame(() =>
			tryStartGame(map.value, GameModeIds.FFA, seed, [{name: getSetting("player-name")}], 0, true, m),
		);
	};
	return {
		show() {
			chooseTab(customMode);
			void updateMap();
		},
		hide() {
			serial++;
			request?.abort();
			preview?.dispose();
			preview = undefined;
			roster = [];
			setLoading(false);
		},
		busy: () => loading,
		failed: () => setLoading(false),
	};
}
