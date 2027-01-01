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
import {mixer, volumeDefaults, type Channel} from "../../audio/Mixer";
import {tracks, type Track} from "../../audio/Director";
import {appearance, applyAppearance, button, write, syncSoundIcon} from "./Interface";

const channels = [
	["master", tr("Genel ses")],
	["music", tr("Müzik")],
	["combat", tr("Savaş")],
	["ambient", tr("Çevre")],
	["ui", tr("Arayüz ve emirler")],
] as const;

export function soundSettings(root: HTMLElement) {
	root.id = "soundSettings";
	const inputs = new Map<Channel, {input: HTMLInputElement; label: HTMLSpanElement}>();
	const status = document.createElement("p");
	status.id = "nowPlaying";
	status.setAttribute("aria-live", "polite");
	const choose = document.createElement("select");
	choose.id = "soundtrack";
	choose.add(new Option(tr("Dinamik"), ""));
	for (const key of Object.keys(tracks) as Track[]) choose.add(new Option(tracks[key], key));
	choose.onchange = () => mixer.select(choose.value ? (choose.value as Track) : undefined);
	const music = document.createElement("label");
	music.className = "row";
	music.append(tr("Parça"), choose);
	const sync = () => {
		choose.value = mixer.pinned ?? "";
		const off = !mixer.enabled || !mixer.levels.master;
		write(status, off ? tr("Ses kapalı") : !mixer.levels.music ? tr("Müzik kapalı") : tracks[mixer.current]);
		for (const [channel, {input, label}] of inputs) {
			const value = String(mixer.levels[channel]);
			input.value = value;
			input.setAttribute("aria-valuetext", pct(value));
			input.style.setProperty("--volume", value + "%");
			write(label, pct(value));
		}
	};
	for (const [channel, title] of channels) {
		const row = document.createElement("label"),
			slider = document.createElement("input");
		row.className = "row volume";
		slider.type = "range";
		slider.min = "0";
		slider.max = "100";
		slider.id = "volume-" + channel;
		slider.setAttribute("aria-label", title);
		slider.oninput = () => {
			mixer.setLevel(channel, slider.valueAsNumber);
			if (channel === "master") syncSoundIcon();
			sync();
		};
		slider.onchange = () => {
			mixer.save();
			if (channel === "combat") mixer.play("attack", 0.72);
			if (channel === "ambient") mixer.play("harbor", 0.9);
			if (channel === "ui" || channel === "master") mixer.play("activate");
		};
		const value = document.createElement("span");
		inputs.set(channel, {input: slider, label: value});
		value.setAttribute("aria-hidden", "true");
		row.append(title, slider, value);
		root.append(row);
	}
	root.append(
		music,
		status,
		button(tr("Ses ayarlarını sıfırla"), () => {
			for (const [channel] of channels) mixer.setLevel(channel, volumeDefaults[channel]);
			mixer.save();
			appearance.audio = true;
			applyAppearance();
			mixer.select();
			sync();
		}),
	);
	window.addEventListener("scorechange", sync);
	window.addEventListener("appearancechange", sync);
	sync();
}
