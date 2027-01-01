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
import type {APIMapInformation, MapVersion} from "../network/api/MapRegistryRoutes";
import {apiToUserAccount, type UserAccount} from "../network/protocol/util/ProtocolUtils";
import {readRoutes, preparedMap} from "./PreparedMap";
import {areaSpan, installSea, seaPath} from "./PreparedSea";
import {unpackTiles, type LoadedTiles} from "./MapTiles";
import {startTerrainWorker} from "./TerrainThread";
import {GameMap} from "./GameMap";
import {downloadMap, getMapVersion} from "../network/api/MapRegistryRoutes";
import {IllegalStateException} from "../util/Exceptions";

const mapRegistry: Map<string, EncodedMapData> = new Map();
const mapCache: Map<string, Uint8Array> = new Map();
const bundled = new Map<string, string>();

function unpack(data: string) {
	const raw = atob(data);
	const bytes = new Uint8Array(raw.length);
	for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i);
	return bytes;
}

/** Share the bundled map data with the local simulation runner. */
export function cacheMapVersion(id:string,bytes:Uint8Array) {
	mapCache.set(id,bytes);
}

// Load the terrain and navigation data concurrently. A blocked worker
// (e.g. an older WebView) falls back to the same decoder on this thread.
async function loadTiles(encoded: Uint8Array) {
	const worker = startTerrainWorker();
	if (!worker) return unpackTiles(encoded);
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		return await new Promise<LoadedTiles>((resolve, reject) => {
			timer = setTimeout(reject, 15000);
			worker.onmessage = e => resolve(e.data);
			worker.onmessageerror = reject;
			worker.onerror = e => { e.preventDefault(); reject(); };
			worker.postMessage({encoded});
		});
	} catch {
		return unpackTiles(encoded);
	} finally {
		clearTimeout(timer);
		worker.terminate();
	}
}

type EncodedMapData = {
	name: string;
	author: UserAccount
}

type MapInformation = Omit<APIMapInformation, "author"> & { author: UserAccount };

/**
 * Retrieves a map from the registry by its ID.
 * @param id string ID of the map version
 * @returns the map
 */
export async function mapFromId(id: string): Promise<GameMap> {
	if (!mapCache.has(id)) {
		const encoded = bundled.get(id);
		mapCache.set(id, encoded ? unpack(encoded) : await downloadMap({id}).await(200));
		bundled.delete(id);
	}
	const data = mapCache.get(id);
	if (!data) throw new IllegalStateException("Invalid map cache");
	const [decoded, prepared, sea] = await Promise.all([
		loadTiles(data), preparedMap(id), preparedMap(id, seaPath(id))
	]);
	if (prepared) {
		try {
			const routes = readRoutes(decoded.tiles.length, prepared);
			const map = new GameMap(id, decoded.width, decoded.height, decoded.types, decoded, routes);
			if (sea) installSea(map, data, sea, areaSpan);
			return map;
		} catch {
			// Regenerate missing or incompatible navigation data below.
		}
	}
	const map = new GameMap(id, decoded.width, decoded.height, decoded.types, decoded);
	map.calculateAreaMap();
	map.calculateDistanceMap();
	return map;
}

/**
 * Retrieves the map information from the registry by its ID.
 * @param id string ID of the map version
 * @returns the map information
 */
export async function mapInfoFromId(id: string): Promise<MapVersion & { entry: Omit<MapInformation, "versions"> }> {
	const value = await getMapVersion({id}).await(200);
	return {...value, entry: {...value.entry, author: apiToUserAccount(value.entry.author)}};
}

/**
 * @returns an object containing the names and ids of all default maps (bundled with the game)
 */
export function getDefaultMapIds(): [string, EncodedMapData][] {
	return Array.from(mapRegistry.entries());
}

// The following lines are filled in by the build process
// BUILD_MAPS_REGISTER
// End of map register block