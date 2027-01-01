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
import type {GlobeProjection} from "../game/action/GlobeProjection";
import type {Site, Strategy} from "../game/strategy/Strategy";
import {visibleBlocks} from "./TerrainGrid";

type Indexed = {site: Site; index: number};
type Bucket = {revision: number; camera: GlobeProjection; pose: number;
	cells: Map<number, Indexed[]>; candidates: Indexed[]; sites: Site[]};

const groups = new WeakMap<Strategy, Bucket>();
const span = 64;

/** Broad phase shared by badges and instanced meshes. Only the renderer is
 * culled. Sites continue to build, trade and fight anywhere on the planet. */
export function visibleSites(g: Strategy, map: GlobeProjection) {
	if (map.zoom < 4 || g.sites.size < 64) return g.sites.values();
	let group = groups.get(g);
	if (!group || group.revision !== g.siteRevision || group.camera !== map) {
		group = {revision: g.siteRevision, camera: map, pose: -1, cells: new Map(), candidates: [], sites: []};
		let index = 0;
		for (const site of g.sites.values()) {
			const x = g.x(site.tile), y = g.y(site.tile);
			const key = x - x % span + (y - y % span) * g.width;
			let cell = group.cells.get(key);
			if (!cell) group.cells.set(key, cell = []);
			cell.push({site, index: index++});
		}
		groups.set(g, group);
	}
	const pose = map.revision;
	if (group.pose !== pose) {
		const {cells, candidates, sites} = group;
		const margin = Math.max(42, Math.ceil(Math.min(24, 1.8 + .39 * map.zoom) * 10) + 2);
		group.pose = pose;
		candidates.length = sites.length = 0;
		visibleBlocks(map, span, 0, 0, (map.centerX + margin) * 2, (map.centerY + margin) * 2, (x, y) => {
			const cell = cells.get(x + y * g.width);
			if (cell) for (const entry of cell) candidates.push(entry);
		});
		candidates.sort((a, b) => a.index - b.index);
		for (const entry of candidates) sites.push(entry.site);
	}
	return group.sites;
}
