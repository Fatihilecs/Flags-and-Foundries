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

export const pageSpan = 80;
export const pageSize = 192;
export const gutter = 4;
export const patchCells = 32;
export const atlasSlots = 16;
// The dense World window covers 11.25° W to 56.25° E, 33.75° N to 67.5° N.
// Its pages follow the 32x16 global page table, with the same row stride.
export const region = {left:1200, top:160, width:480, height:240, span:20, scale:4, offset:512};

export function regionalPage(page: number) {
	const key = page - region.offset;
	return Math.floor(key/32)*24 + key%32;
}

export function regionBlend(x: number, y: number, zoom: number) {
	const dx = x-region.left, dy = y-region.top;
	const edge = Math.min(dx,dy,region.width-dx,region.height-dy);
	const smooth = (v: number) => {
		const t = Math.max(0,Math.min(1,v));
		return t*t*(3-2*t);
	};
	return smooth(edge/4)*smooth((zoom-10)/12);
}

/** The images are registered to these exact versions, not to arbitrary maps of the same size. */
export function atlasName(id: string, width: number, height: number) {
	if (id === "N858Os" && width === 1280 && height === 1280) return "europe";
	if (id === "zBgFOr" && width === 2560 && height === 1280) return "world";
	return null;
}

/** Shared diagonal for all levels. Midpoints can morph onto their parent
 * triangles without cracks, including along adjacent patch edges. */
export function patchIndices() {
	const stride = patchCells + 1;
	const indices = new Uint16Array(patchCells * patchCells * 6);
	let offset = 0;
	for (let j = 0; j < patchCells; ++j) {
		for (let i = 0; i < patchCells; ++i) {
			const k = i + stride * j;
			indices.set([k, k+stride, k+1, k+1, k+stride, k+stride+1], offset);
			offset += 6;
		}
	}
	return indices;
}

export function detailLevel(zoom: number, resolution: number, regional = false) {
	// At globe scale one vertex per eight cells is already sub-pixel at the limb.
	const lod = Math.max(-1, Math.log2(zoom / 1.25));
	const level = Math.min(Math.ceil(lod), regional ? 4 : resolution === 2 ? 3 : 2);
	const t = Math.min(1, lod - level + 1);
	return {step: 4 / (2 ** level), blend: t*t*(3-2*t)};
}

/** CPU mirror of the displaced vertex shader, for city and player anchors. */
export class TerrainGrid {
	readonly resolution: number;
	readonly factor: number;
	regional: Uint8Array | null = null;
	private readonly stride: number;

	constructor(private readonly width: number, private readonly height: number, readonly heights: Uint8Array) {
		this.resolution = width === height ? 2 : 1;
		this.stride = width * this.resolution;
		this.factor = this.resolution === 2 ? .024 : .021;
		if (heights.length !== this.stride * height * this.resolution) throw new Error("Incorrect elevation dimensions");
	}

	private vertex(x: number, y: number, zoom: number) {
		if (y <= 0 || y >= this.height || x <= 0 || x >= this.width) return 0;
		const h = this.linear(this.heights,x*this.resolution,y*this.resolution,this.stride);
		if (!this.regional) return h;
		const t = regionBlend(x,y,zoom);
		if (t === 0) return h;
		const r = this.linear(this.regional,(x-region.left)*region.scale,(y-region.top)*region.scale,region.width*region.scale);
		return h+(r-h)*t;
	}

	private linear(data: Uint8Array, x: number, y: number, stride: number) {
		const a = x-.5, b = y-.5, col = Math.floor(a), row = Math.floor(b);
		const u = a-col, v = b-row;
		const left = Math.max(0,col), right = Math.min(stride-1,col+1);
		const top = Math.max(0,row)*stride, bottom = Math.min(data.length-stride,(row+1)*stride);
		const z = ((data[top+left]*(1-u)+data[top+right]*u)*(1-v) +
			(data[bottom+left]*(1-u)+data[bottom+right]*u)*v) / 255;
		return z*z*this.factor;
	}

	private sample(x: number, y: number, step: number, zoom: number) {
		const a = Math.floor(x / step), b = Math.floor(y / step);
		const u = x / step - a, v = y / step - b;
		const l = a*step, t = b*step;
		const h1 = this.vertex(l+step,t,zoom), h2 = this.vertex(l,t+step,zoom);
		if (u+v <= 1) return this.vertex(l,t,zoom)*(1-u-v) + h1*u + h2*v;
		return this.vertex(l+step,t+step,zoom)*(u+v-1) + h1*(1-v) + h2*(1-u);
	}

	heightAt(x: number, y: number, zoom: number, terrainScale = 1) {
		const {step, blend} = detailLevel(zoom*terrainScale,this.resolution,!!this.regional);
		const h = this.sample(x,y,step,zoom);
		return blend === 1 ? h : h*blend + this.sample(x,y,step*2,zoom)*(1-blend);
	}
}

/** Conservative angular bounds work on the back of the sphere, across the
 * date line and at either pole. A pick pass only needs patches near one ray. */
export function visibleBlocks(map: GlobeProjection, span: number, x: number, y: number, w: number, h: number,
	visit: (left: number, top: number, dx: number, dy: number) => void) {
	const pitch = Math.sin(map.viewLatitude), tilt = Math.cos(map.viewLatitude);
	const halfLon = .5 * span * map.spanX / map.width;
	const halfLat = .5 * span * map.spanY / map.height;
	const range = map.radius;
	const rise = map.reliefScale * (map.width===map.height ? .024 : .021);
	const cols = map.width / span;
	const rows = map.height / span;
	const offset = map.tilt;
	const halfHeight = Math.hypot(w/2 + Math.abs(x) + rise+2, h/2 + Math.abs(y) + rise+2);
	const extent = offset + halfHeight/range;
	const limit = (extent >= 1 ? Math.PI : halfHeight / (range * Math.sqrt(1-extent*extent))) + halfLat;
	// Fit each projected patch on both axes. For a point within the patch,
	// Taylor remainder is bounded by half the squared angular displacement
	// (each second partial of the rotated unit sphere has norm at most one).
	const error = .5*(halfLat+halfLon)**2;
	const mid = range+rise*.5, outer = range+rise;
	const shift = offset*range-y;
	for (let j = 0; j < rows; ++j) {
		const lat = (j+.5)*halfLat*2 - map.spanY/2;
		if (Math.abs(lat-map.latitude) > limit) continue;
		const c = Math.cos(lat), s = Math.sin(lat);
		const bound = halfLat + halfLon * Math.min(1,c+halfLat);
		for (let i = 0; i < cols; ++i) {
			const lon = (i+.5)*halfLon*2 - map.spanX/2 - map.longitude;
			const cl = Math.cos(lon), sl = Math.sin(lon);
			const z = c*cl;
			if (s*pitch + z*tilt < -bound) continue;
			const u = c*sl;
			if (Math.abs(u*mid-x) > w/2+2 + Math.abs(u)*rise*.5 +
				outer*(Math.abs(z)*halfLon+Math.abs(s*sl)*halfLat+error)) continue;
			const v = s*tilt-z*pitch;
			if (Math.abs(v*mid+shift) > h/2+2 + Math.abs(v)*rise*.5 +
				outer*(Math.abs(u*pitch)*halfLon+Math.abs(c*tilt+s*cl*pitch)*halfLat+error)) continue;
			visit(i*span,j*span,u*range-x,v*range+shift);
		}
	}
}

// A page covers many terrain patches. Refine near corners and the limb so
// the empty part of a rotated bounding box doesn't trigger a download.
function inFrame(map:GlobeProjection, left:number, top:number, span:number, depth=0):boolean {
	const lon = ((left+span/2)/map.width-.5)*map.spanX-map.longitude;
	const lat = ((top+span/2)/map.height-.5)*map.spanY;
	const c=Math.cos(lat),s=Math.sin(lat),cl=Math.cos(lon),sl=Math.sin(lon);
	const a=span*.5*map.spanX/map.width,b=span*.5*map.spanY/map.height;
	const st=Math.sin(map.viewLatitude),ct=Math.cos(map.viewLatitude);
	const u=c*sl,v=s*ct-c*cl*st,z=s*st+c*cl*ct;
	if(z < -(b+a*Math.min(1,c+b))) return false;
	const r=map.radius, rise=map.reliefScale*(map.width===map.height ? .024 : .021);
	const dx=u*r,dy=(v+map.tilt)*r;
	if(z>0 && Math.abs(dx)<=map.centerX && Math.abs(dy)<=map.centerY) return true;
	const e=.5*(a+b)**2;
	const rx=(r+rise)*(Math.abs(c*cl)*a+Math.abs(s*sl)*b+e)+1;
	const ry=(r+rise)*(Math.abs(u*st)*a+Math.abs(c*ct+s*cl*st)*b+e)+1;
	if(Math.abs(dx+u*rise*.5)>map.centerX+rx+Math.abs(u)*rise*.5 ||
		Math.abs(dy+v*rise*.5)>map.centerY+ry+Math.abs(v)*rise*.5) return false;
	if(depth===4) return true;
	const half=span/2;
	return inFrame(map,left,top,half,depth+1) || inFrame(map,left+half,top,half,depth+1)
		|| inFrame(map,left,top+half,half,depth+1) || inFrame(map,left+half,top+half,half,depth+1);
}

/** Rank pages intersecting the viewport first. Limit the working set even at
 * high latitudes, where many meridians converge into just a few pixels. */
export function nearbyPages(map: GlobeProjection) {
	if (map.zoom <= 2.35) return [];
	const list: {page: number, cost: number}[] = [];
	visibleBlocks(map,pageSpan,0,0,map.centerX*2,map.centerY*2,(x,y,dx,dy) => {
		if (!inFrame(map,x,y,pageSpan)) return;
		const cost = (dx/map.centerX)**2 + (dy/map.centerY)**2;
		list.push({page: x/pageSpan + y/pageSpan * map.width/pageSpan, cost});
	});
	if (map.width === 2560 && map.zoom > 10) {
		// Only examine child pages of visible parents. The region is aligned
		// to the 80-cell grid, including the first and last columns.
		const count = list.length;
		for (let k=0;k<count;k++) {
			const parent = list[k].page;
			const left = parent%32*pageSpan, top = Math.floor(parent/32)*pageSpan;
			if(left<region.left || top<region.top || left>=region.left+region.width || top>=region.top+region.height) continue;
			for(let y=top;y<top+pageSpan;y+=region.span) for(let x=left;x<left+pageSpan;x+=region.span) {
				if(!inFrame(map,x,y,region.span)) continue;
				const page = region.offset + (x-region.left)/region.span + 32*(y-region.top)/region.span;
				const point = map.project(x+region.span/2,y+region.span/2,true);
				const cost = point ? (point.x/map.centerX-1)**2+(point.y/map.centerY-1)**2 : Infinity;
				list.push({page,cost:cost+(map.zoom < 16 ? .64 : -.38)});
			}
		}
	}
	list.sort((a,b) => a.cost-b.cost);
	return list.slice(0,atlasSlots).map(p => p.page);
}
