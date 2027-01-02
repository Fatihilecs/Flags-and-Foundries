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
import type {Strategy, Site} from "./Strategy";
import {rules} from "./Balance";

export const medals = ["dice","crown","phoenix","spark","foundry","chimney","pact","deadline","wolf","voyage","rescue","corridor"] as const;
export type Medal = typeof medals[number];

// Only plain match data goes into Strategy.snapshot. The device collection lives in the UI.
export function newRecord(id: number, known = true) {
	return {id, known, earned: [] as Medal[], sites: 0, factories: 0, allied: false, reign: 0, peak: 0, recovery: 0};
}
type RecordState = ReturnType<typeof newRecord>;
export function award(record: RecordState | undefined, id: number, medal: Medal) {
	if (record?.id === id && !record.earned.includes(medal)) record.earned.push(medal);
}
export function leaderOf(g: Strategy) {
	let leader = -1, best = 0;
	for (const p of g.world.players) {
		if (!p.isAlive() || p.getTroops() <= best) continue;
		best = p.getTroops();
		leader = p.id;
	}
	return leader;
}
export function trackLand(r: RecordState, area: number) {
	r.peak = Math.max(r.peak, area);
	if (!r.recovery && area > 0 && r.peak >= 1000 && area * 10 <= r.peak) r.recovery = r.peak;
	if (r.recovery && area >= r.recovery) award(r, r.id, "phoenix");
}
export function checkSites(r: RecordState, sites: Set<Site>) {
	if (!sites.size || r.earned.includes("foundry")) return;
	let city = 0, port = 0, factory = 0;
	for (const s of sites) if (s.level) {
		if (s.kind === "city") city++;
		if (s.kind === "port") port++;
		if (s.kind === "factory") factory++;
	}
	r.sites = Math.max(r.sites, Math.min(3,city) + Math.min(3,port) + Math.min(3,factory));
	if (Math.min(city, port, factory) >= 3) award(r, r.id, "foundry");
}
export function trackMatch(g: Strategy, sites: Set<Site>) {
	const r = g.medals!;
	const p = g.world.players[r.id];
	if (!p?.isAlive()) return;
	trackLand(r, p.getTerritorySize());
	if (!r.earned.includes("crown")) {
		r.reign = leaderOf(g) === r.id ? r.reign + 1 : 0;
		if (r.reign >= 60 * rules.tps) award(r, r.id, "crown");
	}
	checkSites(r, sites);
}
export function victory(g: Strategy) {
	const r = g.medals;
	if (!r?.known) return;
	if (g.settings.randomCountry && g.settings.nations.length) award(r,r.id,"dice");
	if (r.factories === 1) award(r,r.id,"chimney");
	if (g.settings.diplomacy && !g.settings.teams && !r.allied) award(r,r.id,"wolf");
}
