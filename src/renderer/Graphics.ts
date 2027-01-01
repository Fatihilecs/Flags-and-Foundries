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
import {tr, pct} from "../i18n/Locale";
// Values are stored independently from the simulation and never affect turn timing.
export const choices = {
	civilizations: [tr("Klasik etiketler"), tr("Yatay isimler")],
	armies: [tr("Kapalı"), tr("Açık")],
	lettering: ["Barlow","Serif"],
	textSize: [tr("Küçük"), tr("Normal"), tr("Büyük")],
	resolution: [tr("Otomatik"), pct(65), pct(80), pct(100), pct(150)],
	borders: [tr("Köşeli"),tr("Yumuşak"),tr("Daha yumuşak")],
	meter: [tr("Kapalı"),tr("FPS ve süre"),tr("Ayrıntılı")],
	fps: [tr("Sınırsız"), "30", "45", "60"],
	waves: [tr("Kapalı"), tr("Hafif"), tr("Normal"), tr("Güçlü")],
	speed: [tr("Yavaş"), tr("Normal"), tr("Hızlı")],
	sun: [tr("Kapalı"), tr("Hafif"), tr("Normal"), tr("Parlak")],
	clouds: [tr("Kapalı"), tr("Seyrek"), tr("Normal"), tr("Yoğun")],
	motion: [tr("Sistem"), tr("Hareketli"), tr("Sabit")],
	labels: [tr("Kapalı"), tr("Açık")],
	winter: [tr("Kapalı"), tr("Açık")],
};
export type OptionKey = keyof typeof choices;
export const defaults: Record<OptionKey, number> = {
	civilizations: 1,
	armies: 1,
	lettering: 0,
	textSize: 1,
	resolution: 0,
	borders: 1,
	meter: 0,
	fps: 0,
	waves: 2,
	speed: 1,
	sun: 2,
	clouds: 2,
	motion: 0,
	labels: 1,
	winter: 0,
};
export const graphics = {...defaults};
const key = "wf.graphics1";
try {
	const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
	if (localStorage.getItem("wf.civilizations") === "false") graphics.civilizations = 0;
	for (const k of Object.keys(defaults) as OptionKey[]) {
		if (Number.isInteger(saved[k]) && choices[k][saved[k]]) graphics[k] = saved[k];
	}
} catch {}
export function changeGraphic(option: OptionKey, value: number) {
	if (!Number.isInteger(value) || !choices[option][value]) return;
	graphics[option] = value;
	try {
		localStorage.setItem(key, JSON.stringify(graphics));
	} catch {}
	window.dispatchEvent(new Event("graphicschange"));
}
