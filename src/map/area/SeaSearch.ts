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
import type {Node} from "./AreaCalculator";
import {seaDelta} from "../SeaGeometry";

export type Portal = {node: Node; distance: number};

/** Reusable scratch space for the hierarchical sea graph. As in the original
 * queue, strict comparisons and left-first ties keep equal-cost routes stable.
 * The same portal can be seeded several times from a coastal destination. */
export class SeaSearch {
	private readonly component: Uint32Array;
	private readonly best: Float64Array;
	private readonly heuristic: Float64Array;
	private readonly slot: Int32Array;
	private readonly nodes: Node[] = [];
	private readonly weights: number[] = [];
	private readonly prices: number[] = [];
	private readonly origins = new Map<number, Portal[]>();
	readonly previous: (Node | undefined)[] = [];
	readonly paths: number[][] = [];
	private length = 0;
	private x = 0;
	private y = 0;

	constructor(graph: Node[][], private readonly width: number, private readonly wrap: boolean) {
		// A weak component is a conservative reachability filter. Area zero
		// holds isolated water without portals and is handled by the local BFS.
		const components = this.component = new Uint32Array(graph.length);
		for (let i = 0; i < graph.length; i++) components[i] = i;
		let count = 0;
		for (const area of graph) for (const node of area) {
			count = Math.max(count, node.id + 1);
			if (!node.canonicalAreaId) continue;
			for (const edge of node.edges) {
				const to = edge.node.canonicalAreaId;
				if (!to || to === node.canonicalAreaId) continue;
				const a = this.root(node.canonicalAreaId), b = this.root(to);
				if (a !== b) components[b] = a;
			}
		}
		for (let i = 1; i < components.length; i++) components[i] = this.root(i);
		this.best = new Float64Array(count);
		this.heuristic = new Float64Array(count);
		this.slot = new Int32Array(count);
	}

	private root(n: number) {
		while (this.component[n] !== n) {
			this.component[n] = this.component[this.component[n]];
			n = this.component[n];
		}
		return n;
	}

	connected(a: number, b: number) {
		return !!a && this.component[a] === this.component[b];
	}

	/** Store only the portal distances, never a full grid per port. */
	portals(tile: number, nodes: Node[], span: number, distances: (tile: number) => Uint16Array) {
		let result = this.origins.get(tile);
		if (result) return result;
		const costs = distances(tile);
		result = nodes.map(node => ({node, distance: costs[node.x % span + (node.y % span) * span]}));
		if (this.origins.size >= 1024) {
			const oldest = this.origins.keys().next();
			if (!oldest.done) this.origins.delete(oldest.value);
		}
		this.origins.set(tile, result);
		return result;
	}

	begin(tile: number) {
		this.length = 0;
		this.best.fill(0);
		this.x = tile % this.width;
		this.y = Math.floor(tile / this.width);
	}

	private estimate(node: Node) {
		const dx = node.x - this.x;
		return Math.sqrt((this.wrap ? seaDelta(dx, this.width) : dx) ** 2 + (node.y - this.y) ** 2);
	}

	seed(node: Node, cost: number) {
		const h = this.heuristic[node.id] = this.estimate(node);
		this.previous[node.id] = undefined;
		this.best[node.id] = 1;
		this.insert(this.length++, node, cost + h, cost);
	}

	private copy(from: number, to: number) {
		const node = this.nodes[to] = this.nodes[from];
		this.slot[node.id] = to;
		this.weights[to] = this.weights[from];
		this.prices[to] = this.prices[from];
	}

	private insert(i: number, node: Node, weight: number, price: number) {
		while (i > 0) {
			const p = (i - 1) >>> 1;
			if (weight >= this.weights[p]) break;
			this.copy(p, i);
			i = p;
		}
		this.nodes[i] = node;
		this.weights[i] = weight;
		this.prices[i] = price;
		this.slot[node.id] = i;
	}

	private pop() {
		const last = --this.length;
		this.slot[this.nodes[0].id] = -1;
		if (!last) return;
		const node = this.nodes[last], weight = this.weights[last], cost = this.prices[last];
		let i = 0;
		while (i < (last >>> 1)) {
			let child = 2 * i + 1;
			if (child + 1 < last && this.weights[child + 1] < this.weights[child]) child++;
			if (this.weights[child] >= weight) break;
			this.copy(child, i);
			i = child;
		}
		this.nodes[i] = node;
		this.weights[i] = weight;
		this.prices[i] = cost;
		this.slot[node.id] = i;
	}

	search(area: number) {
		while (this.length) {
			const node = this.nodes[0], cost = this.prices[0];
			if (node.canonicalAreaId === area) return node;
			this.pop();
			for (const edge of node.edges) {
				const to = edge.node, id = to.id, best = this.best[id];
				const next = cost + edge.cost;
				if (best && best <= next) continue;
				if (!best) this.heuristic[id] = this.estimate(to);
				const weight = next + this.heuristic[id];
				if (best && best <= weight) continue;
				const index = best ? this.slot[id] : this.length++;
				if (index >= 0) this.insert(index, to, weight, next);
				this.best[id] = weight;
				this.previous[id] = node;
				this.paths[id] = edge.cache;
			}
		}
		return undefined;
	}
}
