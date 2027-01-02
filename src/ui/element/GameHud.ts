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
import {territoryManager} from "../../game/TerritoryManager";
import {save,canSave} from "./MatchSaves";
import {mapDetails} from "../../renderer/MapDetails";
import {initForeign} from "./Foreign";
import {initOrders} from "./Orders";
import {initMapLayers} from "./MapLayers";
import {initSettings} from "./SettingsPanel";
import {mapNavigationHandler as nav} from "../../game/action/MapNavigationHandler";
import {playerNameRenderingManager} from "../../renderer/manager/PlayerNameRenderingManager";
import {gameTicker} from "../../game/GameTicker";
import {registerSettingListener} from "../../util/settings/UserSettingManager";
import {blockInteraction} from "../UIEventResolver";
import {hideAllUIElements, loadStaticElement, showUIElement} from "../UIManager";
import {interactionManager} from "../../event/InteractionManager";
import {mapActionHandler} from "../../game/action/MapActionHandler";
import {collect, matchAwards, resetMedals} from "../foundry/MedalRoom";
import {victory} from "../../game/strategy/Medals";
import {gameQuitRegistry, gameResultRegistry, gameInitRegistry, gameStartRegistry, quitGame} from "../../game/Game";
import {isPlaying} from "../../game/GameData";
import {clientPlayer} from "../../game/player/PlayerManager";
import {strategy} from "../../game/strategy/Strategy";
import {
	button,
	byId,
	closeSurface,
	dismissDialog,
	help,
	paragraph,
	setFlag,
	showDialog,
	write,
} from "../foundry/Interface";
import {addIcons} from "../foundry/Icons";
import {attackPower, count, elapsedTime, percent, shortCount} from "../foundry/Readout";

//@module ui

loadStaticElement("GameHud");
const hud = byId("GameHudContainer");
const stats=document.createElement("div");
stats.id="countryStats";
stats.setAttribute("aria-label",tr("Ülke istatistikleri"));
try {stats.hidden=localStorage.getItem("faf.stats")==="off";} catch { /* use default */ }
const values=["area","globe","coins","army"].map((icon,i)=>{
	const row=document.createElement("span");
	row.title=[tr("Yüzölçümü · kare"),tr("Kara payı"),tr("Altın"),tr("Asker")][i];
	row.setAttribute("aria-label",row.title);
	const mark=document.createElement("i");
	mark.dataset["ico"]=icon;
	const value=document.createElement("b");
	row.append(mark,value);
	stats.append(row);
	return value;
});
const notice=document.createElement("div");
notice.id="saveNotice";
notice.hidden=true;
notice.setAttribute("role","status");
hud.append(stats,notice);
addIcons(hud);
interactionManager.draggable.add(hud);
for (const id of ["statusBar", "mapTools", "zoomTools", "offer", "command", "dispatch", "worldNews"])
	blockInteraction(id);
initMapLayers();
initOrders();
initForeign();
initSettings();

// Read the live safe-area offsets and flexible resource strip after layout,
// never from a render loop. Floating sheets need not reflow the whole map.
const fixed = Array.from(
	hud.querySelectorAll<HTMLElement>("#statusBar > *,#countryStats,#mapTools,#zoomTools,#worldNews,#offer,#command"),
);
function reserveControls() {
	const boxes: typeof mapDetails.hudBoxes = [];
	for (const el of fixed) {
		const r = el.getBoundingClientRect();
		if (r.width && r.height)
			boxes.push([Math.floor(r.left) - 4, Math.floor(r.top) - 4, Math.ceil(r.right) + 4, Math.ceil(r.bottom) + 4]);
	}
	mapDetails.hudBoxes = boxes;
	mapDetails.hudRevision++;
}
const observer = new ResizeObserver(reserveControls);
for (const el of fixed) observer.observe(el);
observer.observe(hud);

const home = byId("findTerritory"),
	flag = byId("nation");
byId("viewGlobe").onclick = () => {
	closeSurface();
	nav.focus();
};
home.onclick = flag.onclick = () => {
	closeSurface();
	const anchor = playerNameRenderingManager.getPlayerData(clientPlayer).getAnchor();
	if (anchor) nav.focus(anchor);
};

function leave() {
	dismissDialog();
	closeSurface();
	quitGame();
	hideAllUIElements();
	showUIElement("MainMenu");
}
hud.addEventListener("click", (event) => {
	const action = (event.target as Element).closest<HTMLElement>("[data-do]")?.dataset["do"];
	switch (action) {
		case "quit":
			showDialog(tr("Maçtan ayrıl"), [
				paragraph(tr("Kaydedilmemiş ilerleme kaybolacak.")),
				...(canSave() ? [button(tr("Kaydet ve çık"),()=>void save("manual",leave),"row hot")] : []),
				button(tr("Maçtan ayrıl"), leave, "row danger"),
				button(tr("Vazgeç"), dismissDialog),
			]);
			break;
		case "help":
			help();
			break;
		case "in":
		case "out": {
			const x = innerWidth / 2,
				y = innerHeight / 2;
			nav.onMultiTouch(x, y, x, y, action === "in" ? 1.35 : 1 / 1.35);
			break;
		}
	}
});

const clock = byId("gameClock");
registerSettingListener("hud-clock", (show) => (byId("clock").hidden = !show));
const slider = byId<HTMLInputElement>("sliderAttackHidden");
const range = byId("sliderAttackStrength");
const share = byId("sliderAttackNumber"),
	committed = byId("committed");
const balance = byId("goldValue"),
	army = byId("armyValue"),
	limit = byId("limit"),
	density = byId("selectorDensityNumber");
const bar = byId<HTMLButtonElement>("economyBar");
let power = 0;

function updateDispatch() {
	const text = count(Math.floor((clientPlayer.getTroops() * power) / 1000));
	if (committed.textContent !== text || slider.getAttribute("aria-valuenow") !== slider.value) {
		write(committed, text);
		slider.setAttribute("aria-valuenow", slider.value);
		slider.setAttribute("aria-valuetext", (share.textContent ?? "") + " · " + text + tr(" asker"));
	}
}

function setRatio() {
	power = attackPower(slider.valueAsNumber);
	range.style.setProperty("--pos", String(slider.valueAsNumber / 10) + "%");
	write(share, percent(power / 1000));
	mapActionHandler.setPower(power);
	updateDispatch();
}
slider.oninput = setRatio;
slider.onchange = setRatio;

function updateTroops() {
	const troops = clientPlayer.getTroops(),
		gold = clientPlayer.gold,
		capacity = clientPlayer.getCapacity();
	const small = innerWidth <= 640;
	home.hidden = !clientPlayer.getTerritorySize();
	if(!stats.hidden) {
		const land=clientPlayer.getTerritorySize();
		write(values[0],shortCount(land));
		write(values[1],percent(land/Math.max(1,territoryManager.landTiles)));
		write(values[2],shortCount(gold));
		write(values[3],shortCount(troops));
	}
	const goldText = count(gold);
	const troopsText = count(troops);
	const total = count(capacity);
	write(balance, gold >= (small ? 1e6 : 1e7) ? shortCount(gold) : goldText);
	write(army, small && (innerWidth < 385 || troops >= 1e7) ? shortCount(troops) : troopsText);
	write(limit, capacity ? "/ " + (small ? shortCount(capacity) : total) : "");
	write(density, capacity ? percent(troops / capacity) : "");
	const title = tr("Emir merkezi · ") + goldText + tr(" altın · ") + troopsText + " / " + total + tr(" asker");
	if (bar.title !== title) {
		bar.title = title;
		bar.setAttribute("aria-label", title);
	}
	updateDispatch();
}
window.addEventListener("resize", () => {
	if (isPlaying) updateTroops();
});
gameQuitRegistry.register(() => {
	collect(strategy, true);
	resetMedals();
});
gameTicker.registry.register(() => {
	collect(strategy);
	if (gameTicker.getTickCount() % 2 === 0) updateTroops();
	if (gameTicker.getTickCount() % 20 === 0) write(clock, elapsedTime(gameTicker.getElapsedTime()));
});

gameInitRegistry.register(() => {
	resetMedals();
	closeSurface();
	hideAllUIElements();
	showUIElement("GameHud");
	write(clock, "00:00");
	flag.hidden = !clientPlayer.flag;
	flag.title = clientPlayer.name + tr(" · Toprağımı bul");
	setFlag(byId<HTMLImageElement>("nationFlag"), clientPlayer.flag);
	bar.disabled = true;
	byId("spawnHint").hidden = !!strategy?.settings.nations.length;
	slider.value = "500";
	setRatio();
	updateTroops();
});
gameStartRegistry.register(() => {
	bar.disabled = false;
	write(clock,elapsedTime(gameTicker.getElapsedTime()));
	byId("spawnHint").hidden = true;
	updateTroops();
});

gameResultRegistry.register((result) => {
	if (strategy && result.winners.includes(clientPlayer)) victory(strategy);
	closeSurface();
	showDialog(
		tr("Maç sonucu"),
		[paragraph(result.getWinnerString()), ...matchAwards(strategy), button(tr("Ana menüye dön"), leave, "row hot")],
		false,
	);
	collect(strategy, true);
});
