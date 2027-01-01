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
import type {GameGLContext, WebGLUniforms} from "../../GameGLContext";
import type {DebugRendererLayer} from "./DebugRenderer";
import {mapNavigationHandler} from "../../../game/action/MapNavigationHandler";
import {gameMap} from "../../../game/GameData";
import {getSettingObject} from "../../../util/settings/UserSettingManager";
import {compositeVertexShader, constantColorFragmentShader} from "../../shader/ShaderManager";
import {BaseRendererLayer} from "../BaseRendererLayer";

//@module renderer-debug

export class BoatBotWaypointDebugRenderer extends BaseRendererLayer implements DebugRendererLayer {
	readonly useCache = false;
	private program: WebGLProgram;
	private vao: WebGLVertexArrayObject;
	private uniforms: WebGLUniforms<"offset" | "size" | "color">;
	private positionBuffer: WebGLBuffer;

	setup(context: GameGLContext): void {
		this.program = context.requireProgram(compositeVertexShader, constantColorFragmentShader, "Boat waypoint debug renderer failed to init");
		this.positionBuffer = context.createBuffer();
		this.vao = context.createVertexArray(this.program, {name: "pos", size: 2, type: WebGL2RenderingContext.FLOAT, buffer: this.positionBuffer});
		this.uniforms = context.loadUniforms(this.program, "offset", "size", "color");
	}

	render(context: GameGLContext): void {
		context.bind(this.program, this.vao);

		let lineCount = 0;
		for (const [_, targets] of gameMap.boatTargets) {
			for (const target of targets) {
				lineCount += target.path.length - 1;
			}
		}

		const lines = new Float32Array(lineCount * 2);
		let offset = 0;
		for (const [source, targets] of gameMap.boatTargets) {
			for (const target of targets) {
				if (source > target.tile) continue; // Only draw each edge once
				for (let i = 1; i < target.path.length; i++) {
					lines[offset++] = target.path[i - 1] % gameMap.width + 0.5;
					lines[offset++] = Math.floor(target.path[i - 1] / gameMap.width) + 0.5;
					lines[offset++] = target.path[i] % gameMap.width + 0.5;
					lines[offset++] = Math.floor(target.path[i] / gameMap.width) + 0.5;
				}
			}
		}

		const parentWidth = context.viewWidth;
		const parentHeight = context.viewHeight;

		this.uniforms.set2f("offset", mapNavigationHandler.x / parentWidth, mapNavigationHandler.y / parentHeight);
		this.uniforms.set2f("size", mapNavigationHandler.zoom / parentWidth, mapNavigationHandler.zoom / parentHeight);
		this.uniforms.set4f("color", 1, 0, 0, 0.8);

		context.bufferData(this.positionBuffer, lines, WebGL2RenderingContext.STATIC_DRAW);

		context.drawLines(lineCount / 2);
	}
}

getSettingObject("debug-renderer").option("boat-bot-waypoints", new BoatBotWaypointDebugRenderer(), "Boat Bot Waypoints", false);