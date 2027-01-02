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
import {tr, languages, automatic, savedLanguage, setLanguage, languageChanged} from "../../i18n/Locale";
import {automatic as autoEnabled, setAutomatic, save, canSave} from "./MatchSaves";
import {showBenchmark} from "./PerformanceTest";
import {soundSettings} from "../foundry/SoundSettings";
import {choices, defaults, graphics, changeGraphic, type OptionKey} from "../../renderer/Graphics";
import {
	getSetting,
	getSettingObject,
	registerSettingListener,
	updateSetting,
} from "../../util/settings/UserSettingManager";
import type {Option} from "../../util/settings/MultiSelectSetting";
import {showDebugEvents} from "./DebugList";
import {appearance, applyAppearance, button, byId, showDialog, showSurface} from "../foundry/Interface";
import {blockInteraction} from "../UIEventResolver";

const group = document.createElement("div");
group.id = "preferencesList";
function field(parent: HTMLElement, name: string, control: HTMLElement) {
	const label = document.createElement("label");
	label.className = "row";
	label.append(name, control);
	parent.append(label);
}
function section(title: string) {
	const root = document.createElement("details");
	const heading = document.createElement("summary");
	heading.textContent = title;
	root.append(heading);
	group.append(root);
	return root;
}
function toggle(parent: HTMLElement, title: string, checked: boolean, fn: (state: boolean) => void) {
	const input = document.createElement("input");
	input.type = "checkbox";
	input.checked = checked;
	input.onchange = () => fn(input.checked);
	field(parent, title, input);
	return input;
}
function palette(parent: HTMLElement) {
	const theme = getSettingObject("theme");
	const themes = document.createElement("select");
	theme.registerOptionListener((key, option) => {
		themes.add(new Option(key === "foundry" ? tr("Baskı") : key === "pastel" ? "Pastel" : option.label, key));
		themes.value = theme.getSelectedOption();
	});
	themes.onchange = () => theme.select(themes.value).save();
	themes.id = "mapPalette";
	registerSettingListener("theme", (value) => (themes.value = value.id));
	field(parent, tr("Harita paleti"), themes);
}
function technicalSettings() {
	const advanced = section(tr("Gelişmiş"));
	const address = getSettingObject("game-server");
	const url = document.createElement("input");
	url.type = "text";
	url.value = address.get();
	url.onchange = () => {
		const value = address.getMutators().reduce((v, fn) => fn(v), url.value);
		if (address.getRules().every((rule) => rule.rule(value))) {
			updateSetting("game-server", value);
		} else {
			url.setCustomValidity(tr("Geçerli bir sunucu adresi girin."));
			url.reportValidity();
		}
		url.value = address.get();
	};
	url.oninput = () => url.setCustomValidity("");
	field(advanced, tr("Sunucu adresi"), url);
	advanced.append(
		button(tr("Hata ayıklama katmanları"), () => {
			const debug = getSettingObject("debug-renderer");
			const list = document.createElement("div");
			for (const [key, option] of Object.entries(debug.get() as Record<string, Option<unknown>>)) {
				toggle(list, option.label, option.status, (checked) => debug.select(key as never, checked).save());
			}
			showDialog(tr("Hata ayıklama katmanları"), [list]);
		}),
		button(tr("Hata ayıklama olayları"), showDebugEvents),
	);
}
function createSettings() {
 const selector=document.createElement("select");
 selector.id="gameLanguage";
 selector.add(new Option(tr("Otomatik")+" · "+languages[automatic],"auto"));
 for(const [code,name] of Object.entries(languages)) selector.add(new Option(name,code));
 selector.value=savedLanguage();
 field(group,tr("Dil"),selector);
 const notice=document.createElement("small");
 notice.setAttribute("role","status");
 notice.hidden=true;
 group.append(notice);
 selector.onchange=()=>{
  if(!setLanguage(selector.value)){
   selector.value=savedLanguage();
   notice.hidden=false;
   notice.textContent=tr("Dil kaydedilemedi");
   return;
  }
  notice.hidden=!languageChanged();
  if(notice.hidden)return;
  if(group.parentElement?.id==="preferences") location.reload();
  else notice.textContent=tr("Ana menüye dönünce uygulanır");
 };

	const switches = [
		["dark", tr("Koyu tema")],
		["audio", tr("Tüm sesler")],
		["motion", tr("Animasyonlar")],
		["dust", tr("Parçacıklar")],
	] as const;
	const inputs = switches.map(([key, title]) => {
		const input = toggle(group, title, appearance[key], (state) => {
			appearance[key] = state;
			applyAppearance();
		});
		input.dataset["opt"] = key;
		input.disabled = key === "dust" && !appearance.motion;
		return input;
	});
	window.addEventListener("appearancechange", () =>
		switches.forEach(([key], i) => {
			inputs[i].checked = appearance[key];
			inputs[i].disabled = key === "dust" && !appearance.motion;
		}),
	);
	const benchmark = button(tr("Performans testi · 60 sn"), showBenchmark);
	benchmark.id = "benchmark";
	const manual = button(tr("Oyunu kaydet"),()=>void save("manual"));
	manual.id="saveGame";
	const auto=toggle(group,tr("Otomatik kayıt · 2 dk"),autoEnabled,setAutomatic);
	auto.id="autoSave";
	const stats=toggle(group,tr("Ülke istatistikleri"),!byId("countryStats").hidden,enabled=>{
		byId("countryStats").hidden=!enabled;
		try {localStorage.setItem("faf.stats",enabled?"on":"off");} catch { /* session only */ }
	});
	stats.id="showStats";
	group.prepend(benchmark,manual,auto.parentElement!,stats.parentElement!);
	const sound = section(tr("Ses ve müzik"));
	soundSettings(sound);
	inputs[1].parentElement?.after(sound);
	const clock = toggle(group, tr("Maç saati"), getSetting("hud-clock"), (state) => updateSetting("hud-clock", state));
	clock.id = "hud-clock";
	registerSettingListener("hud-clock", (value) => (clock.checked = value));
	const sync: (() => void)[] = [];
	for (const [key, title] of [
		["labels", tr("Şehir adları")],
		["armies", tr("Asker sayıları")],
	] as const) {
		const input = toggle(group, title, !!graphics[key], (state) => changeGraphic(key, Number(state)));
		input.id = "gfx-" + key;
		sync.push(() => (input.checked = !!graphics[key]));
	}
	function choice(root: HTMLElement, key: OptionKey, title: string) {
		const select = document.createElement("select");
		select.id = "gfx-" + key;
		for (const label of choices[key]) select.add(new Option(label));
		select.selectedIndex = graphics[key];
		select.onchange = () => changeGraphic(key, select.selectedIndex);
		sync.push(() => (select.selectedIndex = graphics[key]));
		field(root, title, select);
	}

	const names = section(tr("Medeniyet isimleri"));
	choice(names, "civilizations", tr("İsim biçimi"));
	choice(names, "lettering", tr("Yazı tipi"));
	choice(names, "textSize", tr("Yazı boyutu"));
	const sample = document.createElement("div");
	sample.className = "country-preview";
	sample.textContent = tr("TÜRKİYE");
	const font = () => {
		sample.style.fontFamily = graphics.lettering ? "Georgia,serif" : "Barlow,sans-serif";
	};
	font();
	sync.push(font);
	names.append(sample);
	const reset = button(tr("Varsayılan renklere dön"), () => {});
	for (const key of ["country-fill", "country-outline"] as const) {
		const setting = getSettingObject(key);
		const input = document.createElement("input");
		input.id = key;
		input.type = "color";
		registerSettingListener(key, (value) => {
			input.value = value;
			sample.style.setProperty("--" + key, value);
		});
		input.oninput = () => setting.set(input.value);
		input.onchange = () => updateSetting(key, input.value);
		reset.addEventListener("click", () => updateSetting(key, setting.getDefaultValue()));
		field(names, key === "country-fill" ? tr("Yazı rengi") : tr("Kenarlık rengi"), input);
	}
	names.append(reset);

	const video = section(tr("Grafik ayarları"));
	palette(video);
	choice(video, "resolution", tr("3B çözünürlük"));
	choice(video, "fps", tr("FPS sınırı"));
	choice(video, "meter", tr("Performans göstergesi"));
	choice(video, "borders", tr("Sınır kıvrımı"));
	choice(video, "waves", tr("Dalga yüksekliği"));
	choice(video, "speed", tr("Dalga hızı"));
	choice(video, "sun", tr("Güneş yansıması"));
	choice(video, "clouds", tr("Bulut yoğunluğu"));
	choice(video, "motion", tr("Çevre hareketi"));
	choice(video, "winter", tr("Kış görünümü"));
	video.append(
		button(tr("Grafik ayarlarını sıfırla"), () => {
			if (getSetting("theme").id !== "foundry") getSettingObject("theme").select("foundry").save();
			for (const key of Object.keys(defaults) as OptionKey[])
				if (graphics[key] !== defaults[key]) changeGraphic(key, defaults[key]);
		}),
	);
	window.addEventListener("graphicschange", () => sync.forEach((fn) => fn()));
	technicalSettings();
	Array.from(group.children).forEach((el, i) => (el as HTMLElement).style.setProperty("--i", String(i)));
}

// Move the same controls between the main menu and in-game tool panel.
// This keeps form values, button handlers, and IDs unique across both views.
export function mountSettings(parent: HTMLElement) {
	if (!group.hasChildNodes()) createSettings();
	parent.append(group);
	byId("benchmark").hidden = parent.id !== "preferences";
	byId("saveGame").hidden = parent.id === "preferences" || !canSave();
}

export function initSettings() {
	const panel = byId("SettingsPanel"),
		open = byId("openSettings");
	blockInteraction(panel);
	const close = () => {
		panel.hidden = true;
		open.setAttribute("aria-expanded", "false");
	};
	byId("closeSettings").onclick = close;
	document.addEventListener("pointerdown", (event) => {
		if (!panel.hidden && event.target === byId("GameHudContainer")) close();
	});
	open.onclick = () => {
		if (!panel.hidden) {
			close();
			return;
		}
		mountSettings(byId("gamePreferences"));
		showSurface(panel, close);
		open.setAttribute("aria-expanded", "true");
	};
}
