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
import {applyPreparedMap, preparedMap} from "./PreparedMap";
import {decodeMap} from "./codec/MapCodec";
import {GameMap} from "./GameMap";
import {downloadMap, getMapVersion} from "../network/api/MapRegistryRoutes";
import {IllegalStateException} from "../util/Exceptions";

const mapRegistry: Map<string, EncodedMapData> = new Map();
const mapCache: Map<string, Uint8Array> = new Map();

/** Share the bundled map data with the local simulation runner. */
export function cacheMapVersion(id:string,bytes:Uint8Array) {
	mapCache.set(id,bytes);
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
		mapCache.set(id, await downloadMap({id}).await(200));
	}
	const data = mapCache.get(id);
	if (!data) throw new IllegalStateException("Invalid map cache");
	const ready = preparedMap(id);
	const decoded = decodeMap(data);
	const map = new GameMap(id, decoded.width, decoded.height, decoded.types);
	for (let i = 0; i < decoded.tiles.length; i++) {
		map.setTileId(i, decoded.tiles[i]);
	}
	const prepared = await ready;
	if (prepared) {
		try {
			applyPreparedMap(map, prepared);
			return map;
		} catch {
			map.areaSizes.length = 1;
			map.areaMap.fill(0);
			map.tileInfluence.fill(0);
			map.boatTargets.clear();
		}
	}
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