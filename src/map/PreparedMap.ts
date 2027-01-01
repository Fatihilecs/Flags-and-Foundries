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
import type {GameMap} from "./GameMap";

// Versioned immutable map IDs. Bump the file version when coastline rules change.
export function preparedPath(id: string) {
	return "/atlas/" + id + ".routes-v1.bin";
}

export function applyPreparedMap(map: GameMap, data: Uint8Array) {
	const n = map.tiles.length;
	const {sizes, targets} = JSON.parse(new TextDecoder().decode(data.subarray(n * 8))) as {
		sizes: number[], targets: [number, {tile: number, distance: number, path: number[]}[]][]
	};
	if (sizes[0] !== n) throw new Error("Unexpected map dimensions");
	map.areaMap.set(new Uint16Array(data.buffer, data.byteOffset, n));
	map.distanceMap.set(new Int16Array(data.buffer, data.byteOffset + n * 2, n));
	map.tileInfluence.set(new Uint32Array(data.buffer, data.byteOffset + n * 4, n));
	map.areaSizes.length = 0;
	for (const size of sizes) map.areaSizes.push(size);
	for (const [tile, routes] of targets) map.boatTargets.set(tile, routes);
}

export async function preparedMap(id: string) {
	if (typeof window === "undefined" || typeof DecompressionStream === "undefined" ||
		(id !== "N858Os" && id !== "zBgFOr")) return;
	try {
		const response = await fetch(preparedPath(id));
		if (!response.ok || !response.body) return;
		const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
		return new Uint8Array(await new Response(stream).arrayBuffer());
	} catch {
		return;
	}
}
