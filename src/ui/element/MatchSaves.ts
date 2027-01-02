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
import {mapNavigationHandler as nav} from "../../game/action/MapNavigationHandler";
import {mapTransformHandler} from "../../event/MapTransformHandler";
import {locale, tr} from "../../i18n/Locale";
import {gameMode, isLocalGame, isPlaying} from "../../game/GameData";
import {gameStartRegistry, gameQuitRegistry, gameResultRegistry, quitGame} from "../../game/Game";
import {gameTicker} from "../../game/GameTicker";
import {strategy} from "../../game/strategy/Strategy";
import {FFAGameMode} from "../../game/mode/FFAGameMode";
import {mapFromId} from "../../map/MapRegistry";
import {listMatches, readMatch, writeMatch, type Slot} from "../../game/SaveStore";
import {restoreMatch} from "../../game/SaveGame";
import {territoryRenderer} from "../../renderer/layer/TerritoryRenderer";
import {getSetting} from "../../util/settings/UserSettingManager";
import {hideAllUIElements, showUIElement} from "../UIManager";
import {button, byId, dismissDialog, paragraph, showDialog, write} from "../foundry/Interface";
import {elapsedTime} from "../foundry/Readout";

const key = "faf.autosave";
export let automatic = true;
try {
	automatic = localStorage.getItem(key) !== "off";
} catch {
	/* session only */
}
let timer = 0,
	noticeTimer = 0;
function notice(text: string) {
	const el = byId("saveNotice");
	write(el, text);
	el.hidden = false;
	clearTimeout(noticeTimer);
	noticeTimer = window.setTimeout(() => (el.hidden = true), 2600);
}
export function canSave() {
	return (
		isPlaying && isLocalGame && gameMode instanceof FFAGameMode && gameTicker.isRunning && !gameTicker.isPaused
	);
}
function schedule() {
	clearInterval(timer);
	if (automatic && canSave())
		timer = window.setInterval(() => {
			if (canSave() && !document.hidden) void save("auto");
		}, 120000);
}
export function setAutomatic(value: boolean) {
	automatic = value;
	try {
		localStorage.setItem(key, value ? "on" : "off");
	} catch {
		/* session only */
	}
	schedule();
}
gameStartRegistry.register(schedule);
gameResultRegistry.register(() => clearInterval(timer));
gameQuitRegistry.register(() => {
	clearInterval(timer);
	clearTimeout(noticeTimer);
	byId("saveNotice").hidden = true;
});

let writing = false;
export async function save(slot: Slot, leave?: () => void) {
	if (!canSave() || writing) return;
	const match = strategy;
	writing = true;
	const valid = () => match === strategy && canSave() && (slot === "manual" || automatic);
	if (leave) showDialog(tr("Kaydediliyor…"), [], false);
	try {
		await writeMatch(slot, valid, () => {
			const {longitude, latitude, magnification} = nav.globe;
			return {
				longitude,
				latitude,
				magnification,
				slider: byId<HTMLInputElement>("sliderAttackHidden").valueAsNumber,
			};
		});
		if (!valid()) return;
		if (leave) leave();
		else notice(slot === "manual" ? tr("Oyun kaydedildi") : tr("Otomatik kayıt tamamlandı"));
	} catch {
		if (!valid()) return;
		if (leave) showDialog(tr("Kayıt başarısız"), [paragraph(tr("Cihaz depolamasını kontrol et."))]);
		else notice(tr("Kayıt başarısız"));
	} finally {
		writing = false;
	}
}

async function load(slot: Slot) {
	if (isPlaying) return;
	showDialog(tr("Yükleniyor…"), [], false);
	let started = false;
	try {
		const state = await readMatch(slot);
		const map = await mapFromId(state.map);
		if (isPlaying) return;
		dismissDialog();
		started = true;
		restoreMatch(map, new FFAGameMode(), state);
		territoryRenderer.manager.forceRepaint(getSetting("theme"));
		const view = state.view;
		if (view && Object.values(view).every(Number.isFinite) && view.magnification > 0) {
			nav.stopFlight();
			nav.globe.longitude = view.longitude;
			nav.globe.latitude = view.latitude;
			nav.globe.resize(innerWidth, innerHeight, view.magnification);
			mapTransformHandler.scale.broadcast();
			mapTransformHandler.move.broadcast();
			const slider = byId<HTMLInputElement>("sliderAttackHidden");
			slider.valueAsNumber = view.slider;
			slider.dispatchEvent(new Event("input"));
		}
	} catch {
		if (started && isPlaying) {
			quitGame();
			hideAllUIElements();
			showUIElement("MainMenu");
		}
		showDialog(tr("Maç açılamadı"), [paragraph(tr("Kayıt okunamadı."))]);
	}
}
export async function savedGames() {
	showDialog(tr("Yükleniyor…"), [], false);
	try {
		const rows = await listMatches();
		const items = rows
			.sort((a, b) => b.saved - a.saved)
			.map((row) => {
				const title = row.slot === "auto" ? tr("Otomatik kayıt") : tr("Elle kayıt");
				const map = row.map === "zBgFOr" ? tr("Dünya") : tr("Avrupa");
				const when = new Date(row.saved).toLocaleString(locale);
				const item = button(
					title + " · " + map + " · " + row.country,
					() => void load(row.slot),
					"row saveSlot",
				);
				item.id = "load-" + row.slot;
				const detail = document.createElement("small");
				detail.textContent = elapsedTime(row.tick * 50) + " · " + when;
				item.append(detail);
				return item;
			});
		showDialog(tr("Kayıtlı oyunlar"), items.length ? items : [paragraph(tr("Henüz kayıt yok."))]);
	} catch {
		showDialog(tr("Kayıtlı oyunlar"), [paragraph(tr("Kayıt okunamadı."))]);
	}
}
