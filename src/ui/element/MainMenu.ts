import {tr, languageChanged} from "../../i18n/Locale";
import {mixer,volumeDefaults} from "../../audio/Mixer";
import {setupMatch} from "./MatchSetup";
import {getSetting, getSettingObject, updateSetting} from "../../util/settings/UserSettingManager";
import {getUIElement, hideAllUIElements, loadStaticElement, showUIElement} from "../UIManager";
import {gameLoadFailRegistry} from "../../game/GameLoader";
import {quitGame} from "../../game/Game";
import {isPlaying} from "../../game/GameData";
import {
	appearance,
	applyAppearance,
	button,
	byId,
	dismissDialog,
	help,
	paragraph,
	showDialog,
} from "../foundry/Interface";
import {mountSettings} from "./SettingsPanel";
import {createMill} from "../foundry/Mill.js";
import {addIcons} from "../foundry/Icons";

//@module ui

loadStaticElement("MainMenu");
const menu = byId("menu");
addIcons(menu);
applyAppearance(false);

const start = byId<HTMLFormElement>("start"),
	input = byId<HTMLInputElement>("playerNameInput");
const play = byId<HTMLButtonElement>("btnStartSingleplayer");
const sheet = byId("sheet"),
	heading = byId("sheetTitle");
const setup = byId<HTMLFormElement>("setup"),
	preferences = byId("preferences");
const footer = byId("menuActions");
const match = setupMatch();
let art: ReturnType<typeof createMill> | undefined;
let returnTo: HTMLElement = play;
function sync() {
	art?.sync();
}
for (const name of ["dialogchange", "appearancechange", "pageshow"]) window.addEventListener(name, sync);
document.addEventListener("visibilitychange", sync);

function pane(mode: "setup" | "prefs" | "") {
	const open = mode !== "";
	if (open) {
		returnTo = mode === "prefs" ? byId("prefs") : play;
		setup.hidden = mode !== "setup";
		preferences.hidden = !setup.hidden;
		heading.textContent = mode === "setup" ? tr("Maç kurulumu") : tr("Ayarlar");
		if (mode === "prefs") mountSettings(preferences);
		else match.show();
		sheet.scrollTop = 0;
	} else if (!setup.hidden) {
		match.hide();
	}
	sheet.inert = !open;
	start.inert = footer.inert = open;
	menu.classList.toggle("editing", open);
	(open ? heading : returnTo).focus({preventScroll: true});
}

function validate() {
	const name = input.value.trim();
	const error =
		name.length < 3
			? tr("En az 3 karakter gir.")
			: name.length > 32
				? tr("En fazla 32 karakter kullan.")
				: /^[a-zA-Z0-9\u00A0-\u00FF\u0100-\u024F\u1E00-\u1EFF\-_. ({)}<>]*$/.test(name)
					? ""
					: tr("Geçersiz karakter var.");
	byId("error").textContent = error;
	input.setAttribute("aria-invalid", String(!!error));
	play.disabled = !!error;
	return !error;
}
input.value = getSetting("player-name");
if (input.value === "Unknown Player") {
	try {
		if (!localStorage.getItem(getSettingObject("player-name").getSaveId())) input.value = tr("Oyuncu");
	} catch {
		input.value = tr("Oyuncu");
	}
}
input.oninput = validate;
validate();
start.onsubmit = (event) => {
	event.preventDefault();
	if (!validate()) return;
	input.value = input.value.trim();
	updateSetting("player-name", input.value);
	pane("setup");
};

function link(text: string, href: string) {
	const a = document.createElement("a");
	a.href = href;
	a.rel = "noopener noreferrer";
	a.target = "_blank";
	a.textContent = text;
	a.className = "row";
	return a;
}

function about() {
	showDialog("Flags & Foundries", [
		link("YouTube · @Fatihilecs", (byId("youtubeChannel") as HTMLAnchorElement).href),
		link("Discord", "https://discord.gg/Zv8p8tXaDA"),
		link("GitHub", "https://github.com/WarFrontIO"),
		button(tr("Yasal bilgi"), () =>
			showDialog(tr("Yasal bilgi"), [
				paragraph(tr("Flags & Foundries · Bir Fatihilecs Oyunu")),
				paragraph(tr("WarFrontIO tabanlıdır. Harita sınırları oynanış için uyarlanmıştır.")),
				link(tr("Oyun lisansı"), "/atlas/foundry/LICENSE.txt"),
				link(tr("Harita verileri ve kaynaklar"), "/atlas/credits.txt"),
				link(tr("Barlow ve Barlow Condensed · SIL OFL"), "/atlas/foundry/OFL.txt"),
				button(tr("Geri"), about),
			]),
		),
		button(tr("Gizlilik"), () =>
			showDialog(tr("Gizlilik"), [
				paragraph(
					tr("Oyuncu adın ve tercihler bu tarayıcıda saklanır. Tek oyunculu maç cihazında çalışır. Dış bağlantılar kendi sitelerinde açılır."),
				),
				button(
					tr("Kayıtlı adı sil"),
					() => {
						const name = getSettingObject("player-name");
						try {
							localStorage.removeItem(name.getSaveId());
						} catch {
							/* Session only. */
						}
						name.set(name.getDefaultValue());
						input.value = tr("Oyuncu");
						validate();
						dismissDialog();
					},
					"row danger",
				),
				button(tr("Geri"), about),
			]),
		),
	]);
}

async function toggleFullscreen() {
	try {
		if (document.fullscreenElement) await document.exitFullscreen();
		else await document.documentElement.requestFullscreen();
	} catch {
		showDialog(tr("Tam ekran"), [
			paragraph(tr("Bu tarayıcıda tam ekran açılamadı.")),
			button(tr("Tamam"), dismissDialog, "row hot"),
		]);
	}
}
menu.addEventListener("click", (e) => {
	const control = (e.target as Element).closest<HTMLElement>("[data-do]");
	switch (control?.dataset["do"]) {
		case "prefs":
			pane("prefs");
			break;
		case "back":
			if (!match.busy()) pane("");
			break;
		case "sound":
			if (mixer.levels.master === 0) {
				mixer.setLevel("master", volumeDefaults.master);
				mixer.save();
				appearance.audio = true;
			} else appearance.audio = !appearance.audio;
			applyAppearance();
			mixer.play("activate");
			break;
		case "full":
			void toggleFullscreen();
			break;
		case "help":
			help();
			break;
		case "more":
			about();
			break;
	}
});
document.addEventListener("keydown", (event) => {
	if (event.key === "Escape" && art && !sheet.inert && !match.busy() && !document.querySelector("dialog[open]"))
		pane("");
});
const page = getUIElement("MainMenu");
page.onShow(() => {
	if (languageChanged()) { location.reload(); return; }
	art = createMill(byId("mill"), appearance);
	sync();
});
page.hideListeners.register(() => {
	art?.dispose();
	art = undefined;
	match.hide();
	sheet.inert = true;
	start.inert = footer.inert = false;
	menu.classList.remove("editing");
	setup.hidden = preferences.hidden = true;
});
gameLoadFailRegistry.register((error) => {
	console.error(error);
	if (isPlaying) quitGame();
	match.failed();
	if (!art) {
		hideAllUIElements();
		showUIElement("MainMenu");
		pane("setup");
	}
	showDialog(tr("Maç açılamadı"), [
		paragraph(tr("Harita yüklenemedi. Bağlantını kontrol edip tekrar dene.")),
		button(tr("Tamam"), dismissDialog, "row hot"),
	]);
});
