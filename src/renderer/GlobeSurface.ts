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
import {graphics} from "./Graphics";
import {mapDetails} from "./MapDetails";
import {gameQuitRegistry} from "../game/Game";
import {AtlasSurface} from "./AtlasSurface";
import {atlasName} from "./TerrainGrid";
import {GameGLContext} from "./GameGLContext";
import {gameMap} from "../game/GameData";
import {mapNavigationHandler} from "../game/action/MapNavigationHandler";
import {terrainNoise} from "./TerrainTasks";
import {Relief} from "./Relief";
import {cloudsFragmentShader, globeFragmentShader, globeVertexShader, simpleTextureVertexShader, simpleTextureFragmentShader, skyFragmentShader} from "./shader/ShaderManager";

export type SurfaceLayers = {terrain: WebGLTexture, owners: WebGLTexture, palette: WebGLTexture};

const oceanBase = [[.054,.18,.26],[.514,.667,.701],[.0389,.096,.151],[.202,.286,.354]] as const;

export class GlobeSurface {
	private readonly noise = terrainNoise();
	private readonly noiseTexture: WebGLTexture;
	private readonly sky;
	private readonly skyArray;
	private readonly skyUniforms;
	private readonly clouds;
	private readonly cloudArray;
	private composite?: {program: WebGLProgram, array: WebGLVertexArrayObject, sampler:WebGLUniformLocation|null};
	private weather?: {texture:WebGLTexture,framebuffer:WebGLFramebuffer,width:number,height:number};
	private readonly cloudUniforms;
	private readonly program;
	private readonly vao;
	private readonly uniforms;
	private readonly points;
	private readonly slopes;
	private readonly elements;
	private readonly pickBuffer;
	private readonly map = mapNavigationHandler.globe;
	private mesh: Relief;
	private atlas: AtlasSurface | null = null;
	private source?: typeof gameMap;
	private layers: SurfaceLayers;
	private territory: WebGLTexture;
	private get seconds(){
		if(graphics.motion===2||graphics.motion===0&&this.motion.matches)return 0;
		return performance.now()/1000;
	}
	private readonly motion = window.matchMedia("(prefers-reduced-motion: reduce)");

	constructor(private readonly context: GameGLContext) {
		const gl = context.raw;
		this.sky = context.requireProgram(simpleTextureVertexShader, skyFragmentShader, "Sky shader failed");
		this.skyArray = context.createVertexArray(this.sky, GameGLContext.positionAttribute());
		this.skyUniforms = context.loadUniforms(this.sky, "radius", "viewport", "oceanBase");
		this.clouds = context.requireProgram(simpleTextureVertexShader, cloudsFragmentShader, "Weather shader failed");
		this.cloudArray = context.createVertexArray(this.clouds, GameGLContext.positionAttribute());
		this.cloudUniforms = context.loadUniforms(this.clouds, "camera", "viewport", "seconds", "noiseMap", "opacity");
		this.program = context.requireProgram(globeVertexShader, globeFragmentShader, "Terrain shader failed");
		this.uniforms = context.loadUniforms(this.program, "origin", "relief", "camera", "span", "viewport", "terrain", "territory", "noiseMap", "seconds", "mode", "borderStyle", "oceanStyle");
		this.points = context.createBuffer();
		this.slopes = context.createBuffer();
		this.vao = context.createVertexArray(this.program,
			{name: "point", size: 4, type: gl.FLOAT, buffer: this.points},
			{name: "gradient", size: 2, type: gl.FLOAT, buffer: this.slopes});
		this.elements = context.createBuffer();
		this.noiseTexture = context.createTexture(512,512,this.noise,{
			internalFormat: gl.RG8, format: gl.RG, minFilter: gl.LINEAR_MIPMAP_LINEAR, magFilter: gl.LINEAR, wrapS: gl.REPEAT, wrapT: gl.REPEAT
		});
		gl.generateMipmap(gl.TEXTURE_2D);
		this.pickBuffer = context.createFramebuffer(context.createTexture(1,1,null,{internalFormat: gl.RGBA8, format: gl.RGBA}));
		const depth = gl.createRenderbuffer();
		gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
		gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,1,1);
		gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
		gl.bindRenderbuffer(gl.RENDERBUFFER, null);
		context.resetFramebuffer();
		gameQuitRegistry.register(() => {
			this.atlas?.dispose();
			this.atlas = null;
			delete this.source;
			delete this.map.relief;
			if (this.weather) context.deleteTexture(this.weather.texture,this.weather.framebuffer);
			delete this.weather;
		});
	}

	render(texture: WebGLTexture, layers?: SurfaceLayers) {
		const ctx = this.context, gl = ctx.raw, map = this.map;
		if (this.source !== gameMap) {
			this.source = gameMap;
			const name = atlasName(gameMap.id,gameMap.width,gameMap.height);
			this.mesh = new Relief(gameMap, this.noise, name ? 12 : 4);
			ctx.bind(this.program,this.vao);
			ctx.bufferData(this.points, this.mesh.vertices, gl.STATIC_DRAW);
			ctx.bufferData(this.slopes, this.mesh.slopes, gl.STATIC_DRAW);
			gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.elements);
			gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,this.mesh.indices,gl.STATIC_DRAW);
			this.atlas?.dispose();
			this.atlas = null;
			if (name) {
				try {
					const atlas = this.atlas = new AtlasSurface(ctx,map,"/atlas/"+name);
					atlas.load().catch(error => {
						if (this.atlas === atlas) console.warn("Using available map layers",error);
					});
				} catch (error) {
					console.warn("Using standard terrain",error);
				}
			}
			map.relief = {
				heightAt: (x,y) => this.atlas?.grid?.heightAt(x,y,map.zoom,ctx.terrainScale) ?? this.mesh.heightAt(x,y),
				pick: (x,y) => this.pick(x,y)
			};
		}
		if (!layers) {
			this.drawMesh(1, texture);
			return;
		}
		this.layers = layers;
		this.territory = texture;
		const [r,g,b] = oceanBase[Number(mapDetails.print) + 2*Number(mapDetails.night)];
		if (map.radius > Math.hypot(map.centerX,map.centerY)+64) {
			gl.clearColor(r,g,b,1);
			gl.clear(gl.COLOR_BUFFER_BIT);
		} else {
			ctx.bind(this.sky,this.skyArray);
			this.skyUniforms.set4f("oceanBase",r,g,b,1);
			this.skyUniforms.set1f("radius",map.radius*ctx.density);
			this.skyUniforms.set2f("viewport",gl.canvas.width,gl.canvas.height);
			ctx.drawTriangles(2);
		}
		this.drawMesh(0,texture);

		// At close range, leave a clear tactical view under the clouds.
		const fade = Math.min(1, Math.min(map.centerX,map.centerY) / map.radius);
		if (!graphics.clouds || fade < .12 || map.tilt > 0.15) return;
		// Clouds are low-frequency. Under pressure shade one sample per
		// 2x2 block, keeping the ground, labels and depth at full buffer size.
		const reduced = ctx.terrainScale <= .6;
		const width = reduced ? Math.ceil(gl.canvas.width/2) : gl.canvas.width;
		const height = reduced ? Math.ceil(gl.canvas.height/2) : gl.canvas.height;
		if (reduced && (!this.weather || this.weather.width !== width || this.weather.height !== height)) {
			if (this.weather) ctx.deleteTexture(this.weather.texture,this.weather.framebuffer);
			const texture = ctx.createTexture(width,height,null,{
				format:gl.RGBA,internalFormat:gl.RGBA8,minFilter:gl.LINEAR,magFilter:gl.LINEAR
			});
			this.weather = {texture,framebuffer:ctx.createFramebuffer(texture),width,height};
		}
		if (reduced && this.weather) {
			ctx.bindFramebuffer(this.weather.framebuffer);
			ctx.viewport(width,height);
			ctx.stopBlend();
			gl.clearBufferfv(gl.COLOR,0,[0,0,0,0]);
		}
		ctx.bind(this.clouds,this.cloudArray);
		ctx.bindTexture(this.noiseTexture,0);
		const u = this.cloudUniforms;
		u.set1i("noiseMap",0);
		u.set4f("camera",map.radius*width/ctx.viewWidth,map.longitude,Math.sin(map.viewLatitude),Math.cos(map.viewLatitude));
		u.set2f("viewport",width,height);
		u.set1f("seconds",this.seconds);
		u.set1f("opacity",[0,.42,.78,1][graphics.clouds] * fade * (1-map.tilt/.15));
		ctx.drawTriangles(2);
		if (reduced && this.weather) {
			ctx.resetFramebuffer();
			ctx.viewport();
			ctx.startBlendNatural();
			if (!this.composite) {
				const program = ctx.requireProgram(simpleTextureVertexShader,simpleTextureFragmentShader,"Cloud scaling failed");
				this.composite = {program,array:ctx.createVertexArray(program,GameGLContext.positionAttribute()),
					sampler:gl.getUniformLocation(program,"texture_data")};
			}
			const {program,array,sampler} = this.composite;
			ctx.bind(program,array);
			ctx.bindTexture(this.weather.texture,0);
			gl.uniform1i(sampler,0);
			ctx.drawTriangles(2);
		}
	}

	private drawMesh(mode: number, texture: WebGLTexture, x = 0, y = 0) {
		const ctx = this.context, gl = ctx.raw, u = this.uniforms, map = this.map;
		if (this.atlas?.grid) {
			this.atlas.draw(mode,texture,this.layers,this.noiseTexture,x,y,this.seconds*[.55,1,1.65][graphics.speed]);
			return;
		}
		const pick = mode === 2;
		ctx.bind(this.program, this.vao);
		ctx.bindTexture(this.noiseTexture,2);
		ctx.bindTexture(this.layers.terrain,1);
		ctx.bindTexture(texture,0);
		u.set1i("territory",0);
		u.set1i("terrain",1);
		u.set1i("noiseMap",2);
		u.set1i("mode",mode);
		u.set2f("span",map.spanX,map.spanY);
		u.set2f("viewport",pick ? 1 : ctx.viewWidth,pick ? 1 : ctx.viewHeight);
		u.set2f("origin",x,y);
		u.set2f("relief",map.reliefScale,map.tilt);
		u.set4f("camera",map.radius,map.longitude,Math.sin(map.viewLatitude),Math.cos(map.viewLatitude));
		u.set1f("seconds",this.seconds*[.55,1,1.65][graphics.speed]);
		u.set1i("borderStyle",graphics.borders);
		u.set2f("oceanStyle",[0,.5,1,1.5][graphics.waves],[0,.5,1,1.4][graphics.sun]);
		gl.enable(gl.DEPTH_TEST);
		gl.clear(gl.DEPTH_BUFFER_BIT);
		this.mesh.visible(map,x,y,pick ? 1 : ctx.viewWidth,pick ? 1 : ctx.viewHeight, (start,count) => {
			ctx.calls++;
			ctx.triangles += count/3;
			gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,start * Uint32Array.BYTES_PER_ELEMENT);
		});
		gl.disable(gl.DEPTH_TEST);
	}

	/** Rasterize just the hit pixel. A steep ridge can occlude another tile. */
	private pick(x: number, y: number) {
		const ctx = this.context, gl = ctx.raw;
		const bytes = new Uint8Array(4);
		ctx.bindFramebuffer(this.pickBuffer);
		ctx.viewport(1,1);
		ctx.stopBlend();
		gl.disable(gl.DITHER);
		gl.clearBufferfv(gl.COLOR,0,[1,1,1,1]);
		this.drawMesh(2,this.territory,x-this.map.centerX,y-this.map.centerY);
		gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
		ctx.resetFramebuffer();
		gl.enable(gl.DITHER);
		ctx.startBlendNatural();
		ctx.viewport();
		const col = bytes[0] + bytes[1]*256, row = bytes[2] + bytes[3]*256;
		return col < gameMap.width && row < gameMap.height ? row * gameMap.width + col : -1;
	}
}
