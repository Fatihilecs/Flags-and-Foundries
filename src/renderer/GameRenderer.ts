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
import {caps} from "../performance/FrameStats";
import {profiler} from "../performance/Profiler";
import {FrameMeter} from "./FrameMeter";
import {graphics} from "./Graphics";
import type {RendererLayer} from "./layer/RendererLayer";
import {windowResizeHandler} from "../event/WindowResizeHandler";
import {mapTransformHandler} from "../event/MapTransformHandler";
import {interactionManager} from "../event/InteractionManager";
import {MapResolution, FrameClock} from "./MapResolution";
import {gameInitRegistry, gameQuitRegistry} from "../game/Game";
import {EventHandlerRegistry} from "../event/EventHandlerRegistry";
import {GameGLContext} from "./GameGLContext";
import {SortedArray} from "../util/SortedArray";

//@module renderer

/**
 * Main renderer for anything canvas related in the game.
 * Paints images on multiple layers (in order) to the canvas.
 * @internal
 */
export class GameRenderer {
	private readonly meter = new FrameMeter();
	private readonly canvas: HTMLCanvasElement;
	private readonly context: GameGLContext;
	private readonly resolution: MapResolution;
	private layers: SortedArray<RendererLayer> = new SortedArray();

	constructor() {
		this.canvas = document.createElement("canvas");
		this.canvas.id = "gameCanvas";
		this.canvas.style.position = "absolute";
		this.canvas.style.left = "0";
		this.canvas.style.top = "0";
		this.canvas.style.zIndex = "-1";
		//TODO: Notify user if webgl is not supported (can't play this game...)
		const gl = this.canvas.getContext("webgl2", {premultipliedAlpha: false, antialias: false}) as WebGL2RenderingContext;
		const info = gl.getExtension("WEBGL_debug_renderer_info");
		const software = !!info && /llvmpipe|softpipe|swiftshader|software/i.test(String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)));
		this.resolution = new MapResolution(software);
		this.context = new GameGLContext(gl);
		this.context.startBlendNatural();


		document.body.appendChild(this.canvas);
		gameQuitRegistry.register(() => {
			cancelAnimationFrame(this.frame);
			this.frame = this.presented = 0;
			this.meter.hide();
			profiler.reset();
			this.clock = new FrameClock();
			this.resolution.reset();
			this.lastResolution = -1;
		});
		mapTransformHandler.move.register(() => this.resolution.move());
	}

	/**
	 * Changes rendering context, allows relevant layers to be added.
	 * Note: Choose large unique ids for third party contexts to avoid conflicts.
	 * @internal
	 */
	switchContext(context: number) {
		if (!this.frame) this.frame = requestAnimationFrame(this.doRenderTick);
		this.layers.clear();
		renderingContextInit.broadcast(context, this.context);
	}

	/**
	 * Register a new layer to be rendered.
	 *
	 * This renderer will be rendered on top of all other layers.
	 * Note that you will have to re-register every time the renderer is changed (e.g. when a game is started).
	 *
	 * @param layer the layer to be rendered.
	 * @param zIndex the z-index of the layer. Layers with higher z-index will be rendered on top of layers with lower z-index.
	 */
	registerLayer(layer: RendererLayer, zIndex: number): void {
		try {
			layer.init(this.context);
			this.layers.add(layer, zIndex);
		} catch (e) {
			//TODO: warn user
			console.error(e);
		}
	}

	/**
	 * Tick layers and render them to the canvas.
	 */
	overlay: (()=>void) | undefined;
	private frame = 0;
	private presented = 0;
	get renderedFrames() { return this.presented; }
	private clock = new FrameClock();
	private lastResolution=-1;
	private readonly doRenderTick = (now:number) => {
		const limit = caps[graphics.fps];
		if (!this.clock.due(now,limit)) {
			this.frame = requestAnimationFrame(this.doRenderTick);
			return;
		}
		if(this.lastResolution!==graphics.resolution){
			this.lastResolution=graphics.resolution;
			this.resizeBuffer();
		}
		const gesture = interactionManager.touchPoints.size > 1 || interactionManager.drag.has();
		if (this.resolution.frame(now,gesture,limit) && !graphics.resolution) this.resizeBuffer();
		this.context.terrainScale = graphics.resolution ? 1 : this.resolution.terrainScale;
		this.context.calls = this.context.triangles = this.context.objects = 0;
		const measure = profiler.recording || (graphics.meter === 2 && !document.hidden);
		if (measure) profiler.begin(this.context, now);
		else if (profiler.active) profiler.reset();
		this.overlay?.();
		this.layers.forEach(layer => {
			layer.render(this.context);
		});
		this.presented++;
		if (measure) profiler.end(this.context, now);
		if (graphics.meter && !profiler.recording) this.meter.sample(now,this.context,graphics.meter===2);
		else this.meter.hide();
		this.frame = requestAnimationFrame(this.doRenderTick);
	}

	resize(this: void, width: number, height: number): void {
		const {canvas,context} = gameRenderer;
		const dpr = window.devicePixelRatio;
		const w = context.viewWidth = Math.max(1, Math.round(width/dpr));
		const h = context.viewHeight = Math.max(1, Math.round(height/dpr));
		canvas.style.width = `${w}px`;
		canvas.style.height = `${h}px`;
		gameRenderer.resizeBuffer();
	}

	private resizeBuffer() {
		const {viewWidth,viewHeight} = this.context;
		const density = graphics.resolution ? Math.min([0,.65,.8,1,1.5][graphics.resolution],Math.sqrt(3200000/(viewWidth*viewHeight))) :
			this.resolution.density(viewWidth,viewHeight,window.devicePixelRatio);
		const w = Math.max(1,Math.round(viewWidth*density)), h = Math.max(1,Math.round(viewHeight*density));
		if (this.canvas.width === w && this.canvas.height === h) return;
		this.canvas.width = w;
		this.canvas.height = h;
		this.context.viewport();
	}
}

export const rendererContextGameplay = 1;

export const gameRenderer = new GameRenderer();
export const renderingContextInit = new EventHandlerRegistry<[number, GameGLContext]>();

windowResizeHandler.register(gameRenderer.resize);
gameInitRegistry.register(() => gameRenderer.switchContext(rendererContextGameplay));
