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
import {tr, pct} from "../../i18n/Locale";
import {graphics, changeGraphic} from "../../renderer/Graphics";
import {cityZoom, mapDetails, placeName} from "../../renderer/MapDetails";
import {atlasName} from "../../renderer/TerrainGrid";
import {gameInitRegistry} from "../../game/Game";
import {gameMap} from "../../game/GameData";
import {mapNavigationHandler} from "../../game/action/MapNavigationHandler";
import {showSurface} from "../foundry/Interface";
import {blockInteraction} from "../UIEventResolver";
import {resolveElement} from "../UIElement";

export function initMapLayers() {
	function onClick(el: HTMLElement, click: () => void) {
		el.onclick = click;
	}
	const button = resolveElement("mapLayers");
	const panel = resolveElement("mapLayerPanel");
	const search = resolveElement("findPlace") as HTMLInputElement;
	const results = resolveElement("placeResults");
	const modes = ["mapAuto", "mapTerrain", "mapPolitical"].map((id) => resolveElement(id));
	const snow = resolveElement("mapSnow");
	const names = resolveElement("mapLabels");

	const pitch = resolveElement("cameraPitch") as HTMLInputElement;
	const angle = resolveElement("pitchValue");
	try {
		const saved = localStorage.getItem("warfront.cameraPitch");
		if (saved !== null && /^([0-5]?[0-9]|6[0-2])$/.test(saved)) pitch.value = saved;
	} catch {
		/* Storage may be disabled. */
	}
	const updatePitch = () => {
		mapNavigationHandler.globe.maxPitch = pitch.valueAsNumber;
		angle.textContent = pitch.value + "°";
	};
	pitch.oninput = updatePitch;
	pitch.onchange = () => {
		try {
			localStorage.setItem("warfront.cameraPitch", pitch.value);
		} catch {
			/* Session only. */
		}
	};
	updatePitch();
	const opacity = resolveElement("countryOpacity") as HTMLInputElement;
	const value = resolveElement("opacityValue");
	const key = "warfront.closeCountryOpacity";
	const selectMode = (index: number) => {
		mapDetails.mode = index;
		modes.forEach((el, i) => el.setAttribute("aria-pressed", String(i === index)));
	};
	try {
		const saved = localStorage.getItem(key);
		if (saved !== null && /^([0-9]{1,2}|100)$/.test(saved)) opacity.value = saved;
	} catch {
		/* Storage may be disabled. */
	}
	function updateOpacity() {
		mapDetails.closeOpacity = opacity.valueAsNumber / 100;
		value.textContent = pct(opacity.value);
	}
	updateOpacity();
	opacity.oninput = () => {
		selectMode(0);
		updateOpacity();
	};
	opacity.onchange = () => {
		try {
			localStorage.setItem(key, opacity.value);
		} catch {
			/* Session only. */
		}
	};

	const close = () => toggle(false);
	resolveElement("closeLayers").onclick = close;
	function toggle(show: boolean) {
		button.setAttribute("aria-expanded", String(show));
		if (show) showSurface(panel, close);
		else panel.hidden = true;
		if (!show) {
			search.blur();
			search.value = "";
			results.replaceChildren();
		}
	}

	const civ = resolveElement("civilizationsToggle");
	const supply = resolveElement("supplyToggle");
	try {
		mapDetails.supply = localStorage.getItem("wf.supply") === "true";
	} catch {
		/* Session only. */
	}
	supply.setAttribute("aria-pressed", String(mapDetails.supply));
	onClick(supply, () => {
		mapDetails.supply = !mapDetails.supply;
		supply.setAttribute("aria-pressed", String(mapDetails.supply));
		try {
			localStorage.setItem("wf.supply", String(mapDetails.supply));
		} catch {
			/* Session only. */
		}
	});
	function syncGraphics() {
		mapDetails.civilizations = !!graphics.civilizations;
		mapDetails.winter = !!graphics.winter;
		mapDetails.labels = !!graphics.labels;
		civ.setAttribute("aria-pressed", String(mapDetails.civilizations));
		snow.setAttribute("aria-pressed", String(mapDetails.winter));
		names.setAttribute("aria-pressed", String(mapDetails.labels));
	}
	syncGraphics();
	window.addEventListener("graphicschange", syncGraphics);
	onClick(civ, () => changeGraphic("civilizations", 1 - graphics.civilizations));
	blockInteraction(panel);
	gameInitRegistry.register(() => {
		button.hidden = !atlasName(gameMap.id, gameMap.width, gameMap.height);
		toggle(false);
	});
	onClick(button, () => toggle(panel.hidden));
	modes.forEach((element, index) => {
		onClick(element, () => {
			selectMode(index);
		});
	});
	onClick(snow, () => changeGraphic("winter", 1 - graphics.winter));
	onClick(names, () => changeGraphic("labels", 1 - graphics.labels));
	mapDetails.onPlacesChanged = () => {
		if (search.value) search.dispatchEvent(new Event("input"));
	};
	search.addEventListener("input", () => {
		results.replaceChildren();
		if (!search.value.trim()) return;
		const matches = mapDetails.cities?.search(search.value) ?? [];
		if (!matches.length) results.textContent = mapDetails.cities ? tr("Eşleşen şehir yok") : tr("Şehirler yükleniyor…");
		for (const [x, y, , name] of matches) {
			const row = document.createElement("button");
			row.type = "button";
			row.textContent = placeName(name);
			row.onclick = () => {
				toggle(false);
				mapNavigationHandler.focus({x, y, size: 1, zoom: cityZoom(gameMap.width, x, y)});
			};
			results.appendChild(row);
		}
	});
	search.addEventListener("keydown", (event) => {
		if (event.key === "Enter") results.querySelector("button")?.click();
	});
	panel.addEventListener("keydown", (event) => {
		if (event.key === "Escape") {
			toggle(false);
			button.focus();
		}
	});
	document.addEventListener("pointerdown", (event) => {
		if (!panel.hidden && !panel.contains(event.target as Node) && !button.contains(event.target as Node))
			toggle(false);
	});
}
