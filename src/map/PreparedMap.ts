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
