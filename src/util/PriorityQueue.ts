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
/**
 * Priority queue implementation using a binary heap.
 */
export class PriorityQueue<T> {
	private heap: T[] = [];
	snapshot() { return this.heap; }
	restore(heap: T[]) { this.heap = heap; }

	/**
	 * Create a new priority queue.
	 * @param comparator Comparator function to compare the priority of two values.
	 */
	constructor(private readonly comparator: (a: T, b: T) => boolean) {
	}

	/**
	 * Check if the queue is empty.
	 * @returns Whether the queue is empty.
	 */
	isEmpty(): boolean {
		return this.size() === 0;
	}

	/**
	 * Get the size of the queue.
	 * @returns The size of the queue.
	 */
	size(): number {
		return this.heap.length;
	}

	/**
	 * Get the value at the front of the queue.
	 * @returns The value at the front of the queue.
	 */
	peek(): T {
		return this.heap[0];
	}

	/**
	 * Push a value into the queue.
	 * @param value The value to push.
	 * @returns The new size of the queue.
	 */
	push(value: T): number {
		this.siftUp(value);
		return this.size();
	}

	/**
	 * Pop the value at the front of the queue.
	 * @returns The value at the front of the queue.
	 */
	pop(): T {
		if (this.size() === 1) {
			return this.heap.pop() as T;
		}

		const value = this.heap[0];
		this.siftDown(this.heap.pop() as T);
		return value;
	}

	/**
	 * Update a value in the queue.
	 * WARNING: The new value must have a higher priority than the old value.
	 * @param predicate The predicate to find the value to update.
	 * @param value The new value.
	 * @returns The new size of the queue.
	 */
	update(predicate: (element: T) => boolean, value: T): number {
		const index = this.heap.findIndex(predicate);
		if (index === -1) {
			return this.size();
		}

		this.heap[index] = value;
		this.siftUp(value, index);
		return this.size();
	}

	/**
	 * Sift up a node in the heap.
	 * @param node The node to sift up.
	 * @param index The index of the node in the heap.
	 * @private
	 */
	private siftUp(node: T, index: number = this.size()) {
		while (index > 0) {
			const parentIndex = ((index + 1) >>> 1) - 1;
			if (!this.comparator(node, this.heap[parentIndex])) {
				break;
			}
			this.heap[index] = this.heap[parentIndex];
			index = parentIndex;
		}
		this.heap[index] = node;
	}

	/**
	 * Sift down a node in the heap.
	 * @param node The node to sift down.
	 * @private
	 */
	private siftDown(node: T) {
		let index = 0;
		const maxParent = this.size() >>> 1;
		while (index < maxParent) {
			const leftIndex = (index << 1) + 1;
			const rightIndex = leftIndex + 1;

			const leftValue = this.heap[leftIndex];
			const rightValue = this.heap[rightIndex];
			if (rightIndex < this.size() && this.comparator(rightValue, leftValue)) {
				if (this.comparator(rightValue, node)) {
					this.heap[index] = rightValue;
					index = rightIndex;
				} else {
					break;
				}
			} else {
				if (this.comparator(leftValue, node)) {
					this.heap[index] = leftValue;
					index = leftIndex;
				} else {
					break;
				}
			}
		}
		this.heap[index] = node;
	}
}