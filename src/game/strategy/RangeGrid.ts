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
 * Broad phase for repeated radius queries on a moving, ordered list.
 * Each bit is the item's index, so merging nearby cells preserves the
 * simulation's first-target rule (including across the World date line).
 * Exact distance, ownership and diplomacy checks stay with the caller.
 */
export class RangeGrid<T> {
	private readonly columns: number;
	private readonly rows: number;
	private words = 0;
	private bits = new Uint32Array(0);
	private mask = new Uint32Array(0);
	private source: readonly T[] | undefined;
	private length = 0;
	private readonly candidates: T[] = [];

	constructor(private readonly width: number, height: number, private readonly span: number,
		private readonly wrap: boolean, private readonly tileOf: (item: T) => number) {
		this.columns = Math.ceil(width / span);
		this.rows = Math.ceil(height / span);
	}

	reset() {
		this.source = undefined;
		this.candidates.length = 0;
	}

	private cell(tile: number) {
		return Math.floor((tile % this.width) / this.span)
			+ Math.floor(tile / (this.width * this.span)) * this.columns;
	}

	private build(items: readonly T[]) {
		this.source = items;
		this.length = items.length;
		const words = Math.ceil(items.length / 32);
		if (this.words < words) {
			this.words = words;
			this.bits = new Uint32Array(this.columns * this.rows * words);
			this.mask = new Uint32Array(words);
		} else this.bits.fill(0);
		for (let i = 0; i < items.length; i++) {
			const offset = this.cell(this.tileOf(items[i])) * this.words;
			this.bits[offset + (i >>> 5)] |= 1 << (i & 31);
		}
	}

	/** A patrol may move between two queries in the same tick. */
	move(index: number, from: number, to: number) {
		if (!this.source || from === to) return;
		const before = this.cell(from), after = this.cell(to);
		if (before === after) return;
		const bit = 1 << (index & 31), word = index >>> 5;
		this.bits[before * this.words + word] &= ~bit;
		this.bits[after * this.words + word] |= bit;
	}

	private collect(row: number, left: number, right: number) {
		const start = (row * this.columns + Math.floor(left / this.span)) * this.words;
		const end = (row * this.columns + Math.floor(right / this.span) + 1) * this.words;
		for (let offset = start; offset < end; offset += this.words) {
			for (let k = 0; k < this.words; k++) this.mask[k] |= this.bits[offset + k];
		}
	}

	/** Return a transient view, valid until the next query of this grid. */
	near(items: readonly T[], tile: number): readonly T[] {
		if (items.length < 40 || (this.rows <= 2 && this.columns <= 2)) return items;
		if (this.source !== items || this.length !== items.length) this.build(items);
		const x = tile % this.width, y = Math.floor(tile / this.width);
		const left = x - this.span, right = x + this.span;
		const first = Math.max(0, Math.floor(y / this.span) - 1);
		const last = Math.min(this.rows - 1, Math.floor(y / this.span) + 1);
		this.mask.fill(0);
		for (let row = first; row <= last; row++) {
			this.collect(row, Math.max(0, left), Math.min(this.width - 1, right));
			// Split at the true width, not the last cell boundary. The last
			// column may be narrower than the radar radius.
			if (this.wrap && left < 0) this.collect(row, Math.max(0, this.width + left), this.width - 1);
			if (this.wrap && right >= this.width) this.collect(row, 0, Math.min(this.width - 1, right - this.width));
		}
		let count = 0;
		for (let k = 0; k < this.words; k++) {
			let word = this.mask[k];
			while (word) {
				const bit = 31 - Math.clz32(word & -word);
				this.candidates[count++] = items[(k << 5) + bit];
				word &= word - 1;
			}
		}
		this.candidates.length = count;
		return this.candidates;
	}
}
