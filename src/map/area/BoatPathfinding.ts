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
import {wrapsSea, seaDelta, seaX} from "../SeaGeometry";
import type {Node} from "./AreaCalculator";
import {PriorityQueue} from "../../util/PriorityQueue";
import {areaCalculator} from "./AreaCalculator";
import {territoryManager} from "../../game/TerritoryManager";
import {bordersTile} from "../../util/MathUtil";
import {clientPlayer} from "../../game/player/PlayerManager";
import {gameMap} from "../../game/GameData";
import {checkLineOfSight} from "../../util/VoxelRayTrace";
import {hasTerritoryNear} from "../../game/player/ClientPlayer";

/**
 * Pathfinding for boats.
 * Hierarchical pathfinding with a single level of abstraction.
 * This is heavily adapted to the specific use-case of the game.
 */

/**
 * Calculates a list of waypoints between two points.
 * @param start The starting position.
 * @param end The ending position.
 * @returns The path as an array of cached path indices (these combine to form the path).
 */
export function calculateBoatWaypoints(start: number, end: number): number[] {
	const wrap = wrapsSea(gameMap);
	const startAreaId = areaCalculator.areaIndex[start];
	const startX = start % gameMap.width, startY = Math.floor(start / gameMap.width);

	const estimate = (node:Node) => {
		const dx = node.x-startX;
		return Math.sqrt((wrap ? seaDelta(dx,gameMap.width) : dx)**2 + (node.y-startY)**2);
	};

	// Isolated water bodies share index zero, so verify connectivity locally.
	let inSameArea = false;
	onNeighborWater(end, tile => {
		if (areaCalculator.areaIndex[tile] === startAreaId) {
			inSameArea = true;
		}
	});
	if (inSameArea) {
		const path = findPathInArea(start, end);
		if (!path.length) return [];
		path.push(end);
		return path;
	}

	const queue = new PriorityQueue<[Node, number, number]>((a, b) => a[1] < b[1]);
	const costs = [];
	const parents: { node: Node, cache: number[] }[] = [];
	onNeighborWater(end, tile => {
		const startPoints = findStartsInArea(tile);
		for (const node of areaCalculator.nodeIndex[areaCalculator.areaIndex[tile]]) {
			queue.push([node, startPoints[(node.x % areaCalculator.AREA_SIZE) + (node.y % areaCalculator.AREA_SIZE) * areaCalculator.AREA_SIZE] + estimate(node), startPoints[(node.x % areaCalculator.AREA_SIZE) + (node.y % areaCalculator.AREA_SIZE) * areaCalculator.AREA_SIZE]]);
			costs[node.id] = 1;
		}
	});
	while (!queue.isEmpty()) {
		const [node, _, cost] = queue.pop();
		if (node.canonicalAreaId === startAreaId) {
			const path: number[] = [];
			const first = node.x + node.y * gameMap.width;
			let current = {node, cache: [...findPathInArea(start, first),first]}, last = current;
			while (current !== undefined) {
				appendSmoothed(path, current.cache);
				last = current;
				current = parents[current.node.id];
			}
			appendSmoothed(path, findPathInArea(last.node.x + last.node.y * gameMap.width, end));
			path.push(end);
			return smoothPath(path); //Smooth again for better results
		}
		for (const edge of node.edges) {
			const newCost = cost + edge.cost + estimate(edge.node);
			if (costs[edge.node.id] && costs[edge.node.id] <= newCost) {
				continue;
			}
			if (!costs[edge.node.id]) queue.push([edge.node, newCost, cost + edge.cost]);
			else queue.update(element => element[0] === edge.node, [edge.node, newCost, cost + edge.cost]);
			costs[edge.node.id] = newCost;
			parents[edge.node.id] = {node, cache: edge.cache};
		}
	}
	return [];
}

/**
 * Finds a path between two points in the same area.
 * @param start The starting position.
 * @param end The ending position.
 * @returns The path from start to end.
 */
function findPathInArea(start: number, end: number) {
	const minX = Math.floor((start % gameMap.width) / areaCalculator.AREA_SIZE) * areaCalculator.AREA_SIZE;
	const minY = Math.floor(Math.floor(start / gameMap.width) / areaCalculator.AREA_SIZE) * areaCalculator.AREA_SIZE;
	const width = Math.min(gameMap.width - minX, areaCalculator.AREA_SIZE);
	const height = Math.min(gameMap.height - minY, areaCalculator.AREA_SIZE);
	const startX = start % gameMap.width - minX, startY = Math.floor(start / gameMap.width) - minY;
	const dx = [0, 1, 0, -1, 1, 1, -1, -1], dy = [-1, 0, 1, 0, -1, 1, 1, -1];
	const queue = new PriorityQueue<[number, number, number]>((a, b) => a[2] < b[2]);
	const costMap = new Float64Array(width * height);
	const parentMap = new Uint16Array(width * height);
	onNeighborWater(end, tile => {
		// The landing tile may be just outside the water's search area.
		const x = tile % gameMap.width - minX, y = Math.floor(tile / gameMap.width) - minY;
		if (x < 0 || y < 0 || x >= width || y >= height) return;
		queue.push([x, y, 0]);
		costMap[x + y * width] = 1;
		parentMap[x + y * width] = 1;
	});
	while (!queue.isEmpty()) {
		const [x, y, cost] = queue.pop();
		if (costMap[x + y * width] < cost) {
			continue;
		}
		if (x === startX && y === startY) {
			const path = [];
			let current = startX + startY * width;
			while (current >= 0) {
				path.push(current % width + minX + (Math.floor(current / width) + minY) * gameMap.width);
				current = parentMap[current] - 2;
			}
			if (path[path.length - 1] === end) path.pop(); //Only remove the end if we didn't opt for a neighboring water tile
			return path;
		}
		for (let i = 0; i < 8; i++) {
			const nx = x + dx[i], ny = y + dy[i];
			if (nx < 0 || ny < 0 || nx >= width || ny >= height || gameMap.getDistance(nx + minX + (ny + minY) * gameMap.width) >= 0) {
				continue;
			}
			const newCost = cost + 1 + Math.sqrt((nx - startX) * (nx - startX) + (ny - startY) * (ny - startY));
			if (costMap[nx + ny * width] && costMap[nx + ny * width] <= newCost) {
				continue;
			}
			if (i >= 4 && (gameMap.getDistance(x + minX + (ny + minY) * gameMap.width) >= 0 || gameMap.getDistance(nx + minX + (y + minY) * gameMap.width) >= 0)) {
				continue;
			}
			queue.push([nx, ny, newCost]);
			costMap[nx + ny * width] = newCost;
			parentMap[nx + ny * width] = x + y * width + 2;
		}
	}
	return [];
}

/**
 * Finds costs for all nodes in the area.
 * Note: costs are 1-based, 0 means the node cannot be reached.
 * @param start The starting position.
 * @returns costs for all nodes in the area.
 */
function findStartsInArea(start: number) {
	const minX = Math.floor((start % gameMap.width) / areaCalculator.AREA_SIZE) * areaCalculator.AREA_SIZE;
	const minY = Math.floor(Math.floor(start / gameMap.width) / areaCalculator.AREA_SIZE) * areaCalculator.AREA_SIZE;
	const width = Math.min(gameMap.width - minX, areaCalculator.AREA_SIZE);
	const height = Math.min(gameMap.height - minY, areaCalculator.AREA_SIZE);
	const dx = [0, 1, 0, -1, 1, 1, -1, -1], dy = [-1, 0, 1, 0, -1, 1, 1, -1];
	const stack = [start % gameMap.width - minX, Math.floor(start / gameMap.width) - minY];
	let stackPointer = 2, queuePointer = 0;
	const distanceMap = new Uint16Array(areaCalculator.AREA_SIZE * height);
	distanceMap[start % gameMap.width - minX + (Math.floor(start / gameMap.width) - minY) * areaCalculator.AREA_SIZE] = 1;
	while (queuePointer < stackPointer) {
		const x = stack[queuePointer++];
		const y = stack[queuePointer++];
		const distance = distanceMap[x + y * areaCalculator.AREA_SIZE];
		for (let i = 0; i < 8; i++) {
			const nx = x + dx[i], ny = y + dy[i];
			if (nx < 0 || ny < 0 || nx >= width || ny >= height || distanceMap[nx + ny * areaCalculator.AREA_SIZE] !== 0 || gameMap.getDistance(nx + minX + (ny + minY) * gameMap.width) >= 0) {
				continue;
			}
			if (i >= 4 && (gameMap.getDistance(x + minX + (ny + minY) * gameMap.width) >= 0 || gameMap.getDistance(nx + minX + (y + minY) * gameMap.width) >= 0)) {
				continue;
			}
			distanceMap[nx + ny * areaCalculator.AREA_SIZE] = distance + 1;
			stack[stackPointer++] = nx;
			stack[stackPointer++] = ny;
		}
	}
	return distanceMap;
}

export function canLaunch(tile:number,id:number) {
	const d = gameMap.getDistance(tile);
	if (d===-1 && bordersTile(tile,id)) return true;
	const across=gameMap.acrossDateLine(tile);
	return d<0 && across>=0 && territoryManager.isOwner(across,id);
}

/**
 * Finds a suitable starting point for the pathfinding.
 * Warning: This only works for the local player.
 * @param target The target position.
 * @returns The starting point for the pathfinding or null if none is found.
 */
export function findStartingPoint(target: number): number | null {
	const shores: number[] = [];
	onNeighborWater(target, tile => shores.push(tile));
	let found: number | null = null, foundCost = Infinity;
	for (const water of shores) {
		if (!hasTerritoryNear(areaCalculator.areaIndex[water])) continue;
		const candidate = findPlayerTile(water);
		if (candidate && candidate[1] < foundCost) {
			found = candidate[0];
			foundCost = candidate[1];
		}
	}
	if (found !== null) return found;

	const queue = new PriorityQueue<[Node, number]>((a, b) => a[1] < b[1]);
	const costs = [];
	for (const tile of shores) {
		const startPoints = findStartsInArea(tile);
		for (const node of areaCalculator.nodeIndex[areaCalculator.areaIndex[tile]]) {
			queue.push([node, startPoints[(node.x % areaCalculator.AREA_SIZE) + (node.y % areaCalculator.AREA_SIZE) * areaCalculator.AREA_SIZE]]);
			costs[node.id] = startPoints[(node.x % areaCalculator.AREA_SIZE) + (node.y % areaCalculator.AREA_SIZE) * areaCalculator.AREA_SIZE];
		}
	}
	while (!queue.isEmpty()) {
		const [node, cost] = queue.pop();
		if (cost > costs[node.id]) continue;
		if (cost >= foundCost) {
			break;
		}
		if (hasTerritoryNear(node.canonicalAreaId as number)) {
			const candidate = findPlayerTile(node.x + node.y * gameMap.width);
			if (candidate && cost + candidate[1] < foundCost) {
				found = candidate[0];
				foundCost = cost + candidate[1];
			}
		}
		for (const edge of node.edges) {
			const newCost = cost + edge.cost;
			if (costs[edge.node.id] && costs[edge.node.id] <= newCost) {
				continue;
			}
			queue.push([edge.node, newCost]);
			costs[edge.node.id] = newCost;
		}
	}
	return found;
}

/**
 * Finds the closest water tile allowing creation of a boat.
 * The territory tile bordering the tile in question does not have to be in the same area.
 * @param start The starting position.
 * @returns The closest water tile and the distance to it, or null if no owned shore is reachable.
 */
function findPlayerTile(start: number): [number, number] | null {
	const minX = Math.floor((start % gameMap.width) / areaCalculator.AREA_SIZE) * areaCalculator.AREA_SIZE;
	const minY = Math.floor(Math.floor(start / gameMap.width) / areaCalculator.AREA_SIZE) * areaCalculator.AREA_SIZE;
	const height = Math.min(gameMap.height - minY, areaCalculator.AREA_SIZE), width = Math.min(gameMap.width - minX, areaCalculator.AREA_SIZE);
	const dx = [0, 1, 0, -1, 1, 1, -1, -1], dy = [-1, 0, 1, 0, -1, 1, 1, -1];
	const stack = [(start % gameMap.width) - minX, Math.floor(start / gameMap.width) - minY];
	let stackPointer = 2, queuePointer = 0;
	const distanceMap = new Uint16Array(width * height);
	distanceMap[(start % gameMap.width) - minX + (Math.floor(start / gameMap.width) - minY) * width] = 1;
	while (queuePointer < stackPointer) {
		const x = stack[queuePointer++];
		const y = stack[queuePointer++];
		const distance = distanceMap[x + y * width];
		const tile = x + minX + (y + minY) * gameMap.width;
		if (canLaunch(tile,clientPlayer.id)) {
			return [tile, distance];
		}
		for (let i = 0; i < 8; i++) {
			const nx = x + dx[i], ny = y + dy[i];
			if (nx < 0 || ny < 0 || nx >= width || ny >= height || distanceMap[nx + ny * width] !== 0 || gameMap.getDistance(nx + minX + (ny + minY) * gameMap.width) >= 0) {
				continue;
			}
			if (i >= 4 && (gameMap.getDistance(x + minX + (ny + minY) * gameMap.width) >= 0 || gameMap.getDistance(nx + minX + (y + minY) * gameMap.width) >= 0)) {
				continue;
			}
			distanceMap[nx + ny * width] = distance + 1;
			stack[stackPointer++] = nx;
			stack[stackPointer++] = ny;
		}
	}
	return null;
}

/**
 * Calls the closure for all water tiles neighboring the given tile (including the tile itself).
 * @param tile The tile to check.
 * @param closure The closure to call.
 */
function onNeighborWater(tile: number, closure: (tile: number) => void) {
	const x = tile % gameMap.width, y = Math.floor(tile / gameMap.width);
	for (let i = 0; i < 5; i++) {
		const col = x + [0, 0, 0, -1, 1][i];
		const checkX = wrapsSea(gameMap) && gameMap.getDistance(tile)>=0 ? seaX(col,gameMap.width) : col;
		const checkY = y + [-1, 1, 0, 0, 0][i];
		if (checkX < 0 || checkY < 0 || checkX >= gameMap.width || checkY >= gameMap.height || gameMap.getDistance(checkX + checkY * gameMap.width) >= 0) {
			continue;
		}
		closure(checkX + checkY * gameMap.width);
	}
}

function visibleSegment(a:number,b:number) {
	const w = gameMap.width;
	// Never smooth a portal crossing into a straight line through the map.
	if(wrapsSea(gameMap) && Math.abs(a%w-b%w)>w/2) return false;
	return checkLineOfSight(a%w,Math.floor(a/w),b%w,Math.floor(b/w),gameMap);
}

/**
 * Appends smoothed points to the path.
 * @param path The path to append to.
 * @param points The points to append.
 */
function appendSmoothed(path: number[], points: number[]) {
	if (points.length === 0) return;
	if (path.length === 0) {
		path.push(points[0]);
	}
	while (path.length > 1 && visibleSegment(points[0],path[path.length-2])) {
		path.pop();
	}
	let last = path[path.length - 1];
	for (let i = 0; i < points.length - 1; i++) {
		if (!visibleSegment(points[i+1],last)) {
			path.push(points[i]);
			last = points[i];
		}
	}
	path.push(points[points.length - 1]);
}

/**
 * Smooths the path by removing unnecessary points.
 * @param path The path to smooth
 * @returns The smoothed path
 */
function smoothPath(path: number[]): number[] {
	const result = [];
	if (path.length < 2) return path;
	let last = path[0];
	result.push(last);
	for (let i = 1; i < path.length - 1; i++) {
		if (!visibleSegment(path[i+1],last)) {
			result.push(path[i]);
			last = path[i];
		}
	}
	result.push(path[path.length - 1]);
	return result;
}
/** Expand the shared boat waypoints into water tiles for movement and trade distance. */
export function calculateSeaRoute(start: number, end: number): number[] {
	if (gameMap.getDistance(start) >= 0 || gameMap.getDistance(end) >= 0) return [];
	if (start === end) return [start];
	const points = calculateBoatWaypoints(start, end);
	if (points[points.length - 1] !== end) return [];
	const path = [start], width = gameMap.width;
	for (const tile of points) {
		const last = path[path.length - 1], x = last % width, y = Math.floor(last / width);
		const dx = wrapsSea(gameMap) ? seaDelta(tile%width-x,width) : tile%width-x, dy = Math.floor(tile / width) - y;
		const count = Math.max(Math.abs(dx), Math.abs(dy));
		for (let i = 1; i <= count; i++) {
			const step = seaX(Math.round(x + i * dx / count),width) + Math.round(y + i * dy / count) * width;
			if (gameMap.getDistance(step) >= 0) return [];
			path.push(step);
		}
	}
	return path;
}
