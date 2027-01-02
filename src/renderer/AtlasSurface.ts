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
import {MaterialCache} from "./MaterialCache";
import {ProjectedTerrain} from "./ProjectedTerrain";
import {graphics} from "./Graphics";
import type {GameGLContext} from "./GameGLContext";
import type {SurfaceLayers} from "./GlobeSurface";
import type {GlobeProjection} from "../game/action/GlobeProjection";
import {TerrainGrid, detailLevel, patchCells, patchIndices, region, visibleBlocks} from "./TerrainGrid";
import {CityIndex, mapDetails, type Place} from "./MapDetails";
import {loadBitmap, TerrainPages} from "./TerrainPages";
import {atlasVertexShader, atlasFragmentShader} from "./shader/ShaderManager";

/** View-dependent terrain, with one reusable 32x32 grid per visible patch. */
export class AtlasSurface {
	private readonly program;
	private readonly uniforms;
	private readonly array;
	private readonly offsets;
	private readonly elements;
	private readonly controller = new AbortController();
	private readonly instances: Float32Array;
	private heights: WebGLTexture;
	private regional: WebGLTexture | null = null;
	private base: WebGLTexture;
	private material: WebGLTexture;
	private urban: WebGLTexture;
	private pages: TerrainPages;
	private regionRequest: AbortController | undefined;
	private regionFailed = false;
	private detailStarted = false;
	private readonly projection = new ProjectedTerrain(this.ctx);
	private readonly shading = new MaterialCache(this.ctx);
	private materialsRevision = 0;
	private meshKey = "";
	private count = 0;
	grid?: TerrainGrid;

	constructor(private readonly ctx: GameGLContext, private readonly map: GlobeProjection, private readonly root: string) {
		const gl = ctx.raw;
		this.program = ctx.requireProgram(atlasVertexShader,atlasFragmentShader,"Atlas shader failed");
		this.uniforms = ctx.loadUniforms(this.program,"cachedUV","cachedDepth","cachedSurface","elevation","dimensions","span","relief","camera","origin","viewport",
			"baseMap","pages","lookup","territory","owners","palette","noiseMap","paletteMode","borderStyle","oceanStyle","zoom","display","seconds","mode","lod","material","urban","regional","hasRegion");
		this.offsets = ctx.createBuffer();
		this.array = ctx.createVertexArray(this.program,{name:"corner",size:2,type:gl.FLOAT,buffer:this.offsets});
		gl.vertexAttribDivisor(gl.getAttribLocation(this.program,"corner"),1);
		this.elements = ctx.createBuffer();
		gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.elements);
		gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,patchIndices(),gl.STATIC_DRAW);
		this.instances = new Float32Array(2 * map.width * map.height / (patchCells/4)**2);
	}

	private async loadCities(signal: AbortSignal) {
		const {width,height} = this.map;
		let places: Place[] = [];
		try {
			const response = await fetch(this.root+"/places.json",{signal});
			if (response.ok) {
				const data: unknown = await response.json();
				if (Array.isArray(data)) places = data.filter((row: unknown): row is Place => Array.isArray(row) &&
					row.length === 5 && typeof row[3] === "string" && [0,1,2,4].every(i => Number.isFinite(row[i])) &&
					row[0] >= 0 && row[0] < width && row[1] >= 0 && row[1] < height);
			}
		} catch (error) {
			if (!signal.aborted) console.warn("City labels unavailable",error);
		}
		if (signal.aborted) return;
		mapDetails.cities = new CityIndex(places,width);
		mapDetails.onPlacesChanged?.();
	}

	private async loadDetail(kind: "urban" | "material", path: string, signal: AbortSignal) {
		// Optional close-up textures can arrive independently. A failed
		// transfer must not prevent the globe and the height map from drawing.
		try {
			const image = await loadBitmap(path,signal);
			try {
				if (signal.aborted) return;
				const gl = this.ctx.raw;
				const options = kind === "urban" ? {
					internalFormat:gl.R8,format:gl.RED,minFilter:gl.LINEAR,magFilter:gl.LINEAR
				} : {
					internalFormat:gl.RGBA8,format:gl.RGBA,minFilter:gl.LINEAR_MIPMAP_LINEAR,
					magFilter:gl.LINEAR,wrapS:gl.REPEAT,wrapT:gl.REPEAT
				};
				const texture = this.ctx.createTexture(image.width,image.height,image,options);
				if (kind === "material") gl.generateMipmap(gl.TEXTURE_2D);
				this.ctx.deleteTexture(this[kind]);
				this[kind] = texture;
				this.materialsRevision++;
			} finally {
				image.close();
			}
		} catch (error) {
			if (!signal.aborted) console.warn("Optional map detail unavailable",error);
		}
	}

	async load() {
		const signal = this.controller.signal;
		const {width,height} = this.map;
		const gl = this.ctx.raw;
		void this.loadCities(signal);
		const [buffer,bitmap] = await Promise.all([
			fetch(this.root+"/heights.bin",{signal}).then(response => {
				if (!response.ok) throw new Error("Elevation data unavailable");
				return response.arrayBuffer();
			}),
			loadBitmap(this.root+"/base.webp",signal)
		]);
		const grid = new TerrainGrid(width,height,new Uint8Array(buffer));
		try {
			if (signal.aborted) return;
			const scale = grid.resolution;
			if (bitmap.width !== width*scale || bitmap.height !== height*scale || gl.getParameter(gl.MAX_TEXTURE_SIZE) < bitmap.width) {
				throw new Error("Unsupported terrain resolution");
			}
			this.base = this.ctx.createTexture(bitmap.width,bitmap.height,bitmap,{
				minFilter:gl.LINEAR_MIPMAP_LINEAR,magFilter:gl.LINEAR,wrapS:scale === 1 ? gl.REPEAT : gl.CLAMP_TO_EDGE
			});
			gl.generateMipmap(gl.TEXTURE_2D);
			this.material = this.ctx.createTexture(1,1,new Uint8Array([128,128,128,128]),{
				internalFormat:gl.RGBA8,format:gl.RGBA
			});
			this.urban = this.ctx.createTexture(1,1,null,{internalFormat:gl.R8,format:gl.RED});
			this.heights = this.ctx.createTexture(bitmap.width,bitmap.height,grid.heights,{
				internalFormat:gl.R8,format:gl.RED,minFilter:gl.LINEAR,magFilter:gl.LINEAR
			});
			this.pages = new TerrainPages(this.ctx,this.root,width,height);
			this.grid = grid;
		} finally {
			bitmap.close();
		}
	}

	private streamDetails(grid: TerrainGrid) {
		if (!this.detailStarted && this.map.zoom > 6) {
			this.detailStarted = true;
			const signal = this.controller.signal;
			void this.loadDetail("material","./atlas/materials.png",signal);
			void this.loadDetail("urban",this.root+"/urban.png",signal);
		}
		if (this.regional || this.regionFailed || this.map.width !== 2560) return;
		if (!this.pages.needsRegion) {
			this.regionRequest?.abort();
			this.regionRequest = undefined;
		} else if (!this.regionRequest) {
			const request = this.regionRequest = new AbortController();
			void this.loadRegion(grid,request.signal).catch(error => {
				if (!request.signal.aborted) {
					this.regionFailed = true;
					console.warn("Using global elevation",error);
				}
			});
		}
	}

	private async loadRegion(grid:TerrainGrid,signal:AbortSignal) {
		const gl = this.ctx.raw;
		const response2 = await fetch("./atlas/regional/heights.bin",{signal});
		if (!response2.ok) return;
		const details = new Uint8Array(await response2.arrayBuffer());
		if (details.length !== region.width*region.height*region.scale**2 || signal.aborted) return;
		this.regional = this.ctx.createTexture(region.width*region.scale,region.height*region.scale,details,{
			internalFormat:gl.R8,format:gl.RED,minFilter:gl.LINEAR,magFilter:gl.LINEAR
		});
		grid.regional = details;
	}

	draw(mode: number, territory: WebGLTexture, layers: SurfaceLayers, noise: WebGLTexture, x: number, y: number, seconds: number) {
		const grid = this.grid;
		if (!grid) return;
		const ctx = this.ctx, gl = ctx.raw, map = this.map, u = this.uniforms;
		const pick = mode === 2;
		const w = pick ? 1 : ctx.viewWidth, h = pick ? 1 : ctx.viewHeight;
		const {step,blend} = detailLevel(map.zoom*ctx.terrainScale,grid.resolution,!!grid.regional);
		ctx.bind(this.program,this.array);
		if (!pick) {
			this.pages.bind(map,performance.now());
			this.streamDetails(grid);
		}
		// The pick pass reuses the instance buffer, so include its viewport
		// and origin in the key. The LOD blend itself is a shader uniform.
		const key = [Number(!!grid.regional),map.revision,x,y,w,h,step,blend].join("/");
		if (key !== this.meshKey) {
			this.meshKey = key;
			this.count = 0;
			visibleBlocks(map,patchCells*step,x,y,w,h,(left,top) => {
				this.instances[this.count++] = left;
				this.instances[this.count++] = top;
			});
			if(this.count) ctx.bufferData(this.offsets,this.instances.subarray(0,this.count),gl.STREAM_DRAW);
		}
		const count = this.count;
		if (!count) return;
		ctx.bindTexture(layers.palette,10);
		ctx.bindTexture(this.regional ?? this.heights,9);
		ctx.bindTexture(this.urban,8);
		ctx.bindTexture(this.material,7);
		ctx.bindTexture(this.heights,4);
		ctx.bindTexture(this.base,3);
		ctx.bindTexture(noise,2);
		ctx.bindTexture(layers.owners,1);
		ctx.bindTexture(territory,0);
		u.set1i("territory",0);
		u.set1i("owners",1);
		u.set1i("palette",10);
		u.set1i("noiseMap",2);
		u.set1i("baseMap",3);
		u.set1i("elevation",4);
		u.set1i("pages",5);
		u.set1i("lookup",6);
		u.set1i("material",7);
		u.set1i("urban",8);
		u.set1i("regional",9);
		u.set1i("hasRegion",Number(!!this.regional));
		u.set1i("mode",mode);
		u.set1i("cachedUV",11);
		u.set1i("cachedDepth",12);
		u.set1i("cachedSurface",13);
		u.set1f("seconds",seconds);
		u.set1i("paletteMode",Number(mapDetails.print) + 2*Number(mapDetails.night));
		u.set1i("borderStyle",graphics.borders);
		u.set2f("oceanStyle",[0,.5,1,1.5][graphics.waves],[0,.5,1,1.4][graphics.sun]);
		u.set1f("zoom",map.zoom);
		u.set4f("display",mapDetails.mode,Number(mapDetails.winter),ctx.density,mapDetails.closeOpacity);
		u.set2f("dimensions",map.width,map.height);
		u.set2f("span",map.spanX,map.spanY);
		u.set2f("origin",x,y);
		u.set2f("viewport",w,h);
		u.set2f("lod",step,blend);
		u.set2f("relief",grid.factor * map.reliefScale,map.tilt);
		u.set4f("camera",map.radius,map.longitude,Math.sin(map.viewLatitude),Math.cos(map.viewLatitude));
		gl.enable(gl.DEPTH_TEST);
		gl.clear(gl.DEPTH_BUFFER_BIT);
		const rasterize = () => {
			ctx.calls++;
			ctx.triangles += patchCells*patchCells*count;
			gl.drawElementsInstanced(gl.TRIANGLES,patchCells*patchCells*6,gl.UNSIGNED_SHORT,0,count/2);
		};
		// Under heavy load, cache the mean sea surface. Animated lighting,
		// foam and ripples stay live. Picks always go through the mesh.
		if (!mode) ctx.stopBlend();
		if (!mode && (map.zoom <= 3 || (map.zoom <= 12 && (ctx.terrainScale <= .6 || !graphics.waves))) && this.projection.draw(key,() => {
			u.set1i("mode",3);
			rasterize();
		})) {
			u.set1i("mode",4);
			const clipped = ctx.clipDisc(gl.canvas.width, gl.canvas.height, (map.radius * (1 + map.tilt) +
				grid.factor * map.reliefScale) * ctx.density);
			ctx.drawInstances(0,3,1);
			if (clipped) gl.disable(gl.SCISSOR_TEST);
		} else {
			if (!mode && map.zoom > 3 && !mapDetails.winter &&
				this.shading.prepare(key + "/" + this.pages.revision + "/" + this.materialsRevision + "/" + graphics.waves, () => {
					u.set1i("mode",5);
					rasterize();
				})) u.set1i("mode",6);
			rasterize();
		}
		if (!mode) ctx.startBlendNatural();
		gl.disable(gl.DEPTH_TEST);
	}

	dispose() {
		this.projection.dispose();
		this.shading.dispose();
		this.controller.abort();
		this.regionRequest?.abort();
		mapDetails.cities = null;
		this.pages?.dispose();
		if (this.heights) this.ctx.deleteTexture(this.heights);
		if (this.material) this.ctx.deleteTexture(this.material);
		if (this.urban) this.ctx.deleteTexture(this.urban);
		if (this.regional) this.ctx.deleteTexture(this.regional);
		if (this.base) this.ctx.deleteTexture(this.base);
		this.ctx.deleteBuffer(this.offsets);
		this.ctx.deleteBuffer(this.elements);
		this.ctx.raw.deleteVertexArray(this.array);
		this.ctx.raw.deleteProgram(this.program);
	}
}
