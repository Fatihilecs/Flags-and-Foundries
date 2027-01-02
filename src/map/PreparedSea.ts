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
import type {Node} from "./area/AreaCalculator";
import type {GameMap} from "./GameMap";

/** Immutable per-map portal graph. Regenerate when the area size or the
 * connectivity rules change. A missing or stale asset uses the live builder. */
export function seaPath(id: string) {
	return "./atlas/" + id + ".sea-v1.bin";
}

export const areaSpan = 50;

type Network = {areaIndex: Uint16Array; nodeIndex: Node[][]};
const prepared = new WeakMap<GameMap, Network>();
const magic = 0x31414646;
const header = 8;

export function readySea(map: GameMap) {
	return prepared.get(map);
}

// Detect a fixture for the wrong map revision before applying any data.
function mapStamp(encoded: Uint8Array) {
	let stamp = 2166136261;
	for (const byte of encoded) stamp = Math.imul(stamp ^ byte, 16777619);
	return stamp >>> 0;
}

export function installSea(map: GameMap, encoded: Uint8Array, data: Uint8Array, span: number) {
	const size = map.tiles.length;
	if (data.byteOffset % 4 || data.length % 4 || data.length < header * 4 + size * 2 || size % 2) return false;
	const words = new Uint32Array(data.buffer, data.byteOffset, data.byteLength / 4);
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	const areas = words[4], count = words[5];
	let cursor = header + size / 2;
	if (words[0] !== magic || words[1] !== map.width || words[2] !== map.height || words[3] !== span ||
		words[6] !== words.length || words[7] !== mapStamp(encoded) || !areas || areas > 65536 ||
		count > size || cursor + count * 5 > words.length) return false;
	const areaIndex = new Uint16Array(data.buffer, data.byteOffset + header * 4, size);
	const nodeIndex: Node[][] = Array.from({length: areas}, () => []);
	const nodes: Node[] = [], ordered: Node[] = [];
	for (let i = 0; i < count; i++) {
		const id = words[cursor++], tile = words[cursor++], area = words[cursor++], level = words[cursor++];
		if (id >= count || nodes[id] || tile >= size || !area || area >= areas || areaIndex[tile] !== area) return false;
		const node: Node = {id, x: tile % map.width, y: Math.floor(tile / map.width), level, canonicalAreaId: area, edges: []};
		nodes[id] = node;
		nodeIndex[area].push(node);
		ordered.push(node);
	}
	for (const from of ordered) {
		const edges = words[cursor++];
		if (cursor + edges * 4 > words.length) return false;
		for (let i = 0; i < edges; i++) {
			const node = nodes[words[cursor++]];
			const cost = view.getFloat64(cursor * 4, true);
			cursor += 2;
			const length = words[cursor++];
			if (!node || !Number.isFinite(cost) || cost <= 0 || cursor + length > words.length) return false;
			const cache: number[] = [];
			for (let j = 0; j < length; j++) {
				const tile = words[cursor++];
				if (tile >= size) return false;
				cache.push(tile);
			}
			from.edges.push({node, cost, cache});
		}
	}
	if (cursor !== words.length) return false;
	prepared.set(map, {areaIndex, nodeIndex});
	return true;
}

/** Build-time writer, omitted from the game bundle by tree shaking. */
export function encodeSea(map: GameMap, encoded: Uint8Array, span: number, graph: Network) {
	const ordered = graph.nodeIndex.flat();
	let length = header + map.tiles.length / 2 + ordered.length * 5;
	for (const node of ordered) for (const edge of node.edges) length += 4 + edge.cache.length;
	const words = new Uint32Array(length);
	const view = new DataView(words.buffer);
	words.set([magic, map.width, map.height, span, graph.nodeIndex.length, ordered.length, length, mapStamp(encoded)]);
	new Uint16Array(words.buffer, header * 4, map.tiles.length).set(graph.areaIndex);
	let cursor = header + map.tiles.length / 2;
	for (const node of ordered) {
		words[cursor++] = node.id;
		words[cursor++] = node.x + node.y * map.width;
		words[cursor++] = node.canonicalAreaId ?? 0;
		words[cursor++] = node.level;
	}
	for (const node of ordered) {
		words[cursor++] = node.edges.length;
		for (const edge of node.edges) {
			words[cursor++] = edge.node.id;
			view.setFloat64(cursor * 4, edge.cost, true);
			cursor += 2;
			words[cursor++] = edge.cache.length;
			words.set(edge.cache, cursor);
			cursor += edge.cache.length;
		}
	}
	return new Uint8Array(words.buffer);
}
