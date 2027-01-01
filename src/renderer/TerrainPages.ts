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
	private camera = "";
	private dirty = false;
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
		const path = page >= region.offset ? `/atlas/regional/${regionalPage(page)}.webp` : `${this.root}/${page}.webp`;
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
		const key = [map.longitude,map.latitude,map.pitch,map.radius,map.centerX,map.centerY].join("/");
		if (key !== this.camera) {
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
				if (uploaded >= 2) continue;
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
