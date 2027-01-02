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
import type {GameGLContext} from "./GameGLContext";
import {atlasSlots, gutter, nearbyPages, pageSize, pageSpan, region, regionalPage} from "./TerrainGrid";

const extent = pageSize + gutter*2;

export async function loadBitmap(path: string, signal: AbortSignal) {
	const response = await fetch(path, {signal});
	if (!response.ok) throw new Error(`Map asset unavailable: ${path}`);
	// Atlas alpha is linework data. Premultiplying it would darken roads twice.
	const blob = await response.blob();
	signal.throwIfAborted();
	return createImageBitmap(blob, {colorSpaceConversion: "none", premultiplyAlpha: "none"});
}

/** Bounded GPU cache. No tile servers or network API keys during gameplay.
 * Each visible page gets a slice of one array texture. R maps the page to
 * its slice, G fades the decoded page in over the mipmapped base colour. */
export class TerrainPages {
	private readonly pages: WebGLTexture;
	private readonly lookup: WebGLTexture;
	private readonly entries: Uint8Array;
	private readonly slots: {page: number, since: number}[] = [];
	private readonly pending = new Map<number,AbortController>();
	private readonly missing = new Set<number>();
	private readonly ready = new Map<number,ImageBitmap>();

	private wanted: number[] = [];
	private camera = -1;
	private dirty = false;
	revision = 0;
	private allocated = false;

	constructor(private readonly ctx: GameGLContext, private readonly root: string, private readonly width: number, height: number) {
		const gl = ctx.raw;
		const count = width/pageSpan * (height/pageSpan + (width === 2560 ? 12 : 0));
		this.entries = new Uint8Array(count*2);
		this.lookup = ctx.createTexture(width/pageSpan,count/(width/pageSpan),this.entries,{internalFormat: gl.RG8,format: gl.RG});
		const pages = gl.createTexture();
		if (!pages) throw new Error("Could not allocate atlas cache");
		this.pages = pages;
		gl.bindTexture(gl.TEXTURE_2D_ARRAY,pages);
		// A complete 1x1 texture also lets low-end devices stay at globe resolution.
		gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RGBA8,1,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
		gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
	}

	private request(page: number) {
		const controller = new AbortController();
		this.pending.set(page,controller);
		const signal = controller.signal;
		const path = page >= region.offset ? `./atlas/regional/${regionalPage(page)}.webp` : `${this.root}/${page}.webp`;
		loadBitmap(path,signal).then(bitmap => {
			if (bitmap.width !== extent || bitmap.height !== extent) {
				bitmap.close();
				throw new Error("Incorrect atlas page dimensions");
			}
			if (signal.aborted || !this.wanted.includes(page)) bitmap.close();
			else this.ready.set(page,bitmap);
		}).catch(error => {
			if (signal.aborted) return;
			if (!this.missing.size) console.warn("Keeping base terrain for missing pages",error);
			this.missing.add(page);
		}).finally(() => {
			if(this.pending.get(page)===controller) this.pending.delete(page);
		});
	}

	private upload(page: number, image: ImageBitmap, now: number) {
		const gl = this.ctx.raw;
		if (!this.allocated) {
			gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RGBA8,extent,extent,atlasSlots,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
			this.allocated = true;
		}
		let index = this.slots.length;
		if (index >= atlasSlots) {
			let oldest = Infinity;
			for (let i=0; i<this.slots.length; ++i) {
				const slot = this.slots[i];
				if (!this.wanted.includes(slot.page) && slot.since < oldest) {
					oldest = slot.since;
					index = i;
				}
			}
			const offset = this.slots[index].page*2;
			this.entries[offset] = this.entries[offset+1] = 0;
		}
		gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,index,extent,extent,1,gl.RGBA,gl.UNSIGNED_BYTE,image);
		image.close();
		this.ready.delete(page);
		this.entries[page*2] = index+1;
		this.slots[index] = {page,since: now};
		this.dirty = true;
	}

	bind(map: GlobeProjection, now: number) {
		const gl = this.ctx.raw;
		gl.activeTexture(gl.TEXTURE5);
		gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.pages);
		const key = map.revision;
		const moving = key !== this.camera;
		if (moving) {
			this.camera = key;
			this.wanted = nearbyPages(map);
			for (const [page,controller] of this.pending) {
				if (this.wanted.includes(page)) continue;
				controller.abort();
				this.pending.delete(page);
			}
			for (const [page,bitmap] of this.ready) {
				if (this.wanted.includes(page)) continue;
				bitmap.close();
				this.ready.delete(page);
			}
		}

		// Cap both decoded images and uploads while panning on mobile.
		let uploaded = 0;
		for (const page of this.wanted) {
			if (this.entries[page*2] || this.pending.has(page) || this.missing.has(page)) continue;
			const image = this.ready.get(page);
			if (image) {
				if (uploaded >= (moving ? 1 : 2)) continue;
				this.upload(page,image,now);
				uploaded++;
			} else if (this.pending.size + this.ready.size < 3) this.request(page);
		}
		for (const slot of this.slots) {
			const offset = slot.page*2+1;
			if (this.entries[offset] === 255) continue;
			this.entries[offset] = Math.min(255,Math.ceil((now-slot.since)*1.3));
			this.dirty = true;
		}
		this.ctx.bindTexture(this.lookup,6);
		if (this.dirty) {
			const cols = this.width/pageSpan;
			gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,cols,this.entries.length/(cols*2),gl.RG,gl.UNSIGNED_BYTE,this.entries);
			this.dirty = false;
			this.revision++;
		}
	}

	get needsRegion() {
		return this.wanted.some(page=>page>=region.offset);
	}

	dispose() {
		for(const controller of this.pending.values()) controller.abort();
		this.pending.clear();
		for (const bitmap of this.ready.values()) bitmap.close();
		this.ready.clear();
		this.ctx.deleteTexture(this.pages);
		this.ctx.deleteTexture(this.lookup);
	}
}
