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
const paths: Record<string, string> = {
	folder: "M2 19V5h7l2 2h9v4M2 19l3-8h17l-3 8H2Z",
	ship: "M2 13l10-4 10 4-4 7H6zM6 11V6h12v5M12 6V2M2 22h20",
	user: "M7 9V6l2-3h6l2 3v3l-3 4h-4zM3 21v-4l6-3 3 4 3-4 6 3v4z",
	pencil: "M4 15 16 3l5 5L9 20l-6 1zM14 5l5 5",
	swords: "M3 3l5 1 12 13-3 3L4 8zM14 20l6-6M19 19l3 3M14 7l3-3 4-1-1 5-3 3M4 14l6 6M9 15l-7 7",
	chevs: "!M1 4h5l6 8-6 8H1l6-8zM11 4h5l6 8-6 8h-5l6-8z",
	book: "M2 5q5-2 10 1 5-3 10-1v14q-5-2-10 1-5-3-10-1zM12 6v14",
	full: "M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6",
	sound: "M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14",
	mute: "M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6",
	discord:
		"!M5 4l4-1 1 2h4l1-2 4 1q4 6 4 13l-5 3-2-3 2-1q-6 3-12 0l2 1-2 3-5-3Q1 10 5 4M8 10a2 2.4 0 1 0 .01 0M16 10a2 2.4 0 1 0 .01 0",
	github:
		"!M12 1a11 11 0 0 0-3.5 21.45c.55.1.75-.24.75-.53v-2c-3.06.67-3.7-1.3-3.7-1.3-1.3-2.2-2.05-1.6-2.05-2.2 1.8-.5 2.45 1.2 2.45 1.2 1 1.6 2.45 1.14 3.32.83.1-.7.42-1.2.76-1.5-2.44-.3-5-1.2-5-5.47 0-1.22.44-2.22 1.15-3-.12-.3-.5-1.43.11-2.96 1.48-.44 3.14 1.13 3.14 1.13a11 11 0 0 1 5.48 0s1.89-1.5 3.05-1.13c.6 1.53.22 2.66.11 2.96a4.3 4.3 0 0 1 1.15 3c0 4.28-2.57 5.16-5.01 5.44.4.35.75 1 .75 2v3c0 .29.2.64.75.53A11 11 0 0 0 12 1",
	coins: "!M1 12l4-5h7l2 2-2 5H1zm4-6 2-4h9l2 4-4 1-2-1zm-4 9h10l-2 5H0zm10 5 3-9h7l3 9z",
	army: "!M2 12C2 6 6 3 12 3s10 3 10 9l2 3H0zm4 4h13l-3 5H8zM11 4v6h2V4z",
	orders: "M9 5H5v16h14V5h-4M9 3h6v4H9zM9 12h6M9 16h6",
	clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2",
	gear: "M10 2h4l.6 2.6 2.7 1.6 2.6-.7 2 3.5-2 2v2l2 2-2 3.5-2.6-.7-2.7 1.6L14 22h-4l-.6-2.6-2.7-1.6-2.6.7-2-3.5 2-2v-2l-2-2 2-3.5 2.6.7 2.7-1.6zM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
	leave: "M10 3H4v18h6M9 12h13l-5-5m5 5-5 5",
	area: "M3 4h18v16H3zM9 4v16m6-16v16M3 12h18",
	globe: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20",
	focus: "M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M12 1v7m0 8v7M1 12h7m8 0h7",
	layers: "M1 7l11-5 11 5-11 5zM2 12l10 5 10-5M2 17l10 5 10-5",
	plus: "M5 12h14M12 5v14",
	minus: "M5 12h14",
	close: "M5 5l14 14M19 5 5 19",
	check: "M3 12l6 6L21 6",
	peace: "M2 6l5-2 4 2 5-2 6 3v8l-4 2-5 4-4-1-7-6zM11 6 7 10q1 3 4 1l2-2 6 7M14 14l3 3m-6-1 3 3",
	city: "!M2 21V9h5V4h3V1h2v3h3v8h2V8h5v13zm3-9v5h1v-5zm5-5v4h2V7zm0 7v4h2v-4zm8-1v4h1v-4z",
	factory: "!M1 21V11l7-5v5l7-5v5l3-2V2h4v19zm3-7v3h3v-3zm6 0v3h3v-3zm6 0v3h3v-3z",
	port: "M12 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6v14M6 10h12M2 14q1 5 10 8 9-3 10-8m-20 4v-4h4m12 0h4v4",
	post: "M4 3v7l2 3-2 8h16l-2-8 2-3V3h-4v4h-2V3h-4v4H8V3zM6 13h12M12 17v4",
	missile: "M8 16 6 12l10-9 6-1-1 6-9 10zM6 12l-4-1 4-4h5m1 11 1 4 4-4v-5M6 17l-4 4",
	sam: "M4 4 20 16Q6 22 4 4M12 17l-3 4h8M13 10l6-7M16 2l5 4",
	flag: "M5 22V3h16l-4 5 4 5H5",
	mail: "M2 5h20v14H2zM2 5l10 9L22 5",
	ban: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M5 5l14 14",
};
/** Only local SVG paths are inserted. Player and country names stay text nodes. */
export function icon(name: string) {
	const path = paths[name] || paths["flag"];
	const style = path.startsWith("!")
		? 'fill="currentColor" fill-rule="evenodd"'
		: 'fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.85" stroke-linecap="round"';
	return `<svg aria-hidden="true" viewBox="0 0 24 24" ${style}><path d="${path.replace("!", "")}"/></svg>`;
}

export function addIcons(parent: ParentNode) {
	for (const element of parent.querySelectorAll<HTMLElement>("[data-ico]")) {
		element.innerHTML = icon(element.dataset["ico"] ?? "flag");
	}
}
