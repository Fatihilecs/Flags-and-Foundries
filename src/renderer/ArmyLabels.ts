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
import {visibleSites} from "./VisibleSites";
import {tr,language} from "../i18n/Locale";
import type {LabelBox} from "./CityLabels";
import type {GlobeProjection} from "../game/action/GlobeProjection";
import type {Strategy} from "../game/strategy/Strategy";

const sites = new WeakMap<Strategy, {revision: number; pose: number | string; map: GlobeProjection; boxes: LabelBox[]}>();
const empty: LabelBox[] = [];

// Both name renderers and the city layer use the same projected footprints.
// A static map only needs to update them when sites are placed or removed.
export function siteBoxes(g: Strategy | undefined, map: GlobeProjection): LabelBox[] {
	const z = map.zoom;
	if (!g?.sites.size || z < 1.5) return empty;
	// Some lightweight map previews expose only projection parameters.
	const pose = map.revision ?? [map.longitude, map.latitude, map.radius, map.pitch, map.centerX, map.centerY].join("/");
	const previous = sites.get(g);
	if (previous?.map === map && previous.pose === pose && previous.revision === g.siteRevision) return previous.boxes;
	const boxes: LabelBox[] = [];
	const scale = Math.min(24, Math.max(4.5, 1.8 + 0.39 * z));
	const icon = 9 + z * 2.8;
	const half = z < 4 ? icon / 2 : 5 * scale;
	const above = z < 4 ? icon * 0.72 : 9 * scale;
	const below = z < 4 ? icon * 0.3 + z * 1.3 + 5 : 5 * scale;
	for (const {tile} of visibleSites(g, map)) {
		const p = map.project(g.x(tile) + 0.5, g.y(tile) + 0.5);
		if (!p || p.x < -half || p.y < -below || p.x > map.centerX * 2 + half || p.y > map.centerY * 2 + above)
			continue;
		boxes.push([p.x - half, p.y - above, p.x + half, p.y + below]);
	}
	sites.set(g, {map, pose, revision: g.siteRevision, boxes});
	return boxes;
}

export function armyCount(count: number) {
	const n = Math.floor(count);
	if (n < 1000) return String(n);
	const million = n >= 1000000;
	const scaled = n / (million ? 1000000 : 1000);
	return String(Math.floor(scaled * 10) / 10).replace(".", language==="en"?".":",") + (million ? tr(" Mn") : tr(" B"));
}

// Reserve room below the lettering first, then try the upper and more distant positions.
export function armyBox(
	x: number,
	y: number,
	width: number,
	offset: number,
	w: number,
	h: number,
	boxes: LabelBox[],
	structures: LabelBox[] = empty,
) {
	if (x < 12 || x > w - 12) return undefined;
	const side = width / 2 + 15;
	let fallback: LabelBox | undefined;
	for (const [dx, dy] of [
		[0, offset],
		[0, -offset],
		[0, offset + 21],
		[0, -offset - 21],
		[0, 0],
		[side, -offset],
		[-side, offset],
		[side, offset],
		[-side, -offset],
		[side, 0],
		[-side, 0],
	]) {
		const left = Math.round(x + dx - width / 2),
			top = Math.round(y + dy - 9);
		const right = left + width,
			bottom = top + 18;
		if (left < 2 || right > w - 2 || top < (w < 750 ? 80 : 45) || bottom > h - 60) continue;
		if (boxes.some((b) => left < b[2] + 2 && right > b[0] - 2 && top < b[3] + 2 && bottom > b[1] - 2)) continue;
		const box: LabelBox = [left, top, right, bottom];
		if (structures.some((b) => left < b[2] + 2 && right > b[0] - 2 && top < b[3] + 2 && bottom > b[1] - 2)) {
			fallback ??= box;
			continue;
		}
		boxes.push(box);
		return box;
	}
	// In dense areas retain a readable troop count above map symbols.
	if (fallback) boxes.push(fallback);
	return fallback;
}
