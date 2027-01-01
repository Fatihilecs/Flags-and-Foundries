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
import {areaCalculator} from "../../../map/area/AreaCalculator";
import {mapNavigationHandler} from "../../../game/action/MapNavigationHandler";
import {getSettingObject} from "../../../util/settings/UserSettingManager";
import {BaseRendererLayer} from "../BaseRendererLayer";
import {compositeVertexShader, constantColorFragmentShader} from "../../shader/ShaderManager";

//@module renderer-debug

export class BoatMeshDebugRenderer extends BaseRendererLayer implements DebugRendererLayer {
	readonly useCache = false;
	private program: WebGLProgram;
	private vao: WebGLVertexArrayObject;
	private uniforms: WebGLUniforms<"offset" | "size" | "color">;
	private positionBuffer: WebGLBuffer;
	private edgeCount: number;

	setup(context: GameGLContext): void {
		this.program = context.requireProgram(compositeVertexShader, constantColorFragmentShader, "Boat mesh debug renderer failed to init");
		this.positionBuffer = context.createBuffer();
		this.vao = context.createVertexArray(this.program, {name: "pos", size: 2, type: WebGL2RenderingContext.FLOAT, buffer: this.positionBuffer});
		this.uniforms = context.loadUniforms(this.program, "offset", "size", "color");
	}

	override init(context: GameGLContext) {
		super.init(context);
		let edgeCount = 0;
		for (const nodes of areaCalculator.nodeIndex) {
			for (const node of nodes) {
				edgeCount += node.edges.length; //this includes both ways
			}
		}
		this.edgeCount = edgeCount / 2;

		const edges = new Float32Array(edgeCount * 2);
		let offset = 0;
		for (const nodes of areaCalculator.nodeIndex) {
			for (const node of nodes) {
				for (const neighbor of node.edges) {
					if (neighbor.node.x < node.x || (neighbor.node.x === node.x && neighbor.node.y < node.y)) continue; // Only draw each edge once
					edges[offset++] = node.x + 0.5;
					edges[offset++] = node.y + 0.5;
					edges[offset++] = neighbor.node.x + 0.5;
					edges[offset++] = neighbor.node.y + 0.5;
				}
			}
		}
		context.bufferData(this.positionBuffer, edges, WebGL2RenderingContext.STATIC_DRAW);
	}

	render(context: GameGLContext): void {
		context.bind(this.program, this.vao);

		const parentWidth = context.viewWidth;
		const parentHeight = context.viewHeight;

		this.uniforms.set2f("offset", mapNavigationHandler.x / parentWidth, mapNavigationHandler.y / parentHeight);
		this.uniforms.set2f("size", mapNavigationHandler.zoom / parentWidth, mapNavigationHandler.zoom / parentHeight);
		this.uniforms.set4f("color", 1, 0, 0, 0.8);

		context.drawLines(this.edgeCount);
	}
}

getSettingObject("debug-renderer").option("boat-navigation-mesh", new BoatMeshDebugRenderer(), "Boat Navigation Mesh", false);