import type {GameGLContext} from "../GameGLContext";
import {clientPlayer} from "../../game/player/PlayerManager";
import {boatManager} from "../../game/boat/BoatManager";
import {gameRenderer, rendererContextGameplay, renderingContextInit} from "../GameRenderer";
import {BaseRendererLayer} from "./BaseRendererLayer";
import {shipVertexShader, shipFragmentShader} from "../shader/ShaderManager";
import {mapNavigationHandler} from "../../game/action/MapNavigationHandler";
import {getSetting} from "../../util/settings/UserSettingManager";
import {gameMap} from "../../game/GameData";
import {planCoast, stopTerrainTasks} from "../TerrainTasks";
import {gameQuitRegistry} from "../../game/Game";
import {graphics} from "../Graphics";
import type {SeaLane} from "../SeaLanes";
import {buildShip} from "../ShipModel";

import {buildSite} from "../BuildingModel";
import {buildings, type Kind} from "../../game/strategy/Balance";
import {strategy} from "../../game/strategy/Strategy";

const kinds = Object.keys(buildings) as Kind[];

//@module renderer

class BoatRenderer extends BaseRendererLayer {
	private program: WebGLProgram;
	private uniforms: ReturnType<typeof this.loadUniforms>;
	private models: {array: WebGLVertexArrayObject; buffer:WebGLBuffer; count:number; instances:Float32Array; used:number; building:boolean}[];
	private lanes: SeaLane[];
	private readonly motion = window.matchMedia("(prefers-reduced-motion: reduce)");

	private loadUniforms(context: GameGLContext) {
		return context.loadUniforms(this.program, "viewport", "shadow");
	}

	setup(context: GameGLContext) {
		this.program = context.requireProgram(shipVertexShader, shipFragmentShader, "Ship shader failed");
		const gl = context.raw;
		const attributes = ["placement","attitude","tint","surface"];
		this.models = [false,true].flatMap(distant => [
			buildShip(false,false,distant), buildShip(true,false,distant), buildShip(false,true,distant),
			...kinds.map(kind => buildSite(kind,distant))
		].map((data,index) => {
			const buffer = context.createBuffer();
			const array = context.createVertexArray(this.program,
				{name:"part",size:4,type:gl.FLOAT,data,usage:gl.STATIC_DRAW},
				...attributes.map((name,i)=>({name,buffer,size:4,type:gl.FLOAT,stride:64,offset:i*16})));
			for (const name of attributes) gl.vertexAttribDivisor(gl.getAttribLocation(this.program,name),1);
			return {array,buffer,count:data.length/4,instances:new Float32Array(16*8),used:0,building:index>=3};
		}));
		gameQuitRegistry.register(stopTerrainTasks);
		this.uniforms = this.loadUniforms(context);
	}

	override init(context: GameGLContext) {
		super.init(context);
		this.lanes = [];
		planCoast(gameMap,strategy,lanes => this.lanes = lanes);
	}

	render(context: GameGLContext) {
		const gl = context.raw;
		const globe = mapNavigationHandler.globe;
		const seconds = graphics.motion===2 || (graphics.motion===0 && this.motion.matches) ? 0 : performance.now() / 1000;
		const g = strategy;
		const z = globe.zoom;
		const theme = getSetting("theme");
		gl.enable(gl.DEPTH_TEST);
		gl.depthFunc(gl.LESS);
		const draw = (x: number, y: number, dx: number, dy: number, index: number, owner: number, height = 1) => {
			const building = index >= 3;
			const scale = building
				? Math.min(24, 1.8 + 0.39 * z)
				: Math.min(owner < 0 ? 8 : 24, index === 1 ? 1.25 + 0.45 * z : 2 + 0.57 * z);
			const margin = Math.ceil(scale * (building ? 10 : 14));
			const point = globe.project(x, y, !building);
			if (
				!point ||
				point.depth < 0.14 ||
				point.x < -margin ||
				point.x > context.viewWidth + margin ||
				point.y < -margin ||
				point.y > context.viewHeight + margin
			)
				return;
			const color =
				owner < 0 || !g ? {r: 202, g: 67, b: 32} : theme.getTerritoryColor(g.world.players[owner].baseColor, owner === clientPlayer.id).toRGB();
			const c = Math.min(1, point.depth);
			const next = building ? null : globe.project(x + dx, y + dy, true);
			const heading = next ? Math.atan2((next.y - point.y) / c, next.x - point.x) : -0.48;
			const phase = seconds * 1.85 + x * 0.013 + y * 0.029;
			const distant = scale*context.density < (building ? 4.5 : 3.2);
			const model = this.models[index + (distant ? kinds.length+3 : 0)];
			if (model.used === model.instances.length) {
				const larger = new Float32Array(model.used*2);
				larger.set(model.instances);
				model.instances = larger;
			}
			const data = model.instances;
			let i = model.used;
			data[i++] = point.x-globe.centerX;
			data[i++] = point.y-globe.centerY;
			data[i++] = scale;
			data[i++] = c;
			data[i++] = Math.cos(heading);
			data[i++] = Math.sin(heading);
			data[i++] = building ? 0 : .045*Math.sin(phase);
			data[i++] = building ? 0 : .054*Math.cos(phase*1.3);
			data[i++] = color.r/255;
			data[i++] = color.g/255;
			data[i++] = color.b/255;
			data[i++] = seconds;
			data[i++] = point.depth*(globe.radius+point.rise);
			data[i++] = 1/(globe.radius*1.1);
			data[i++] = height;
			data[i++] = dx || dy ? 1 : 0;
			model.used = i;
		};
		for (const lane of this.lanes) {
			const p = lane.at(seconds),
				next = lane.at(seconds + 0.2);
			draw(p.x, p.y, next.x - p.x, next.y - p.y, 1, -1);
		}
		for (const b of boatManager.getBoats())
			draw(b.getX(), b.getY(), b.getNextX() - b.getX(), b.getNextY() - b.getY(), 2, b.getPlayer().id);
		if (g && z >= 4) {
			for (const site of g.sites.values()) {
				const progress = site.level
					? 1 + Math.min(4, site.level - 1) * 0.07
					: Math.max(0.1, 1 - (site.finish - g.now) / buildings[site.kind].time);
				draw(g.x(site.tile) + 0.5, g.y(site.tile) + 0.5, 0, 0, 3 + kinds.indexOf(site.kind), site.owner, progress);
			}
			for (const ship of [...g.fleet, ...g.trades]) {
				const {x, y, dx, dy} = g.sailing(ship);
				draw(x, y, dx, dy, "hp" in ship ? 0 : 1, ship.owner);
			}
		}
		for (const model of this.models) {
			if (!model.used) continue;
			const count = model.used/16;
			context.bind(this.program,model.array);
			gl.bindBuffer(gl.ARRAY_BUFFER,model.buffer);
			gl.bufferData(gl.ARRAY_BUFFER,model.instances,gl.STREAM_DRAW,0,model.used);
			this.uniforms.set2f("viewport",context.viewWidth,context.viewHeight);
			this.uniforms.set1f("shadow",Number(model.building));
			if (!model.building) gl.depthMask(false);
			context.drawInstances(0,model.building ? model.count : 24,count);
			if (!model.building) gl.depthMask(true);
			this.uniforms.set1f("shadow",0);
			const start = model.building ? 0 : 24;
			context.drawInstances(start,model.count-start,count);
			model.used = 0;
		}
		gl.disable(gl.DEPTH_TEST);
	}
}

export const boatRenderer = new BoatRenderer();
renderingContextInit.register(
	(id) => id === rendererContextGameplay && gameRenderer.registerLayer(boatRenderer, 20),
);
