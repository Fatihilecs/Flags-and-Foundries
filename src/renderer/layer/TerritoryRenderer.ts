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
import {mapRenderer} from "./MapRenderer";
import type {GameGLContext, WebGLUniforms} from "../GameGLContext";
import type {GameTheme} from "../GameTheme";
import {CachedLayer} from "./CachedLayer";
import {gameMap} from "../../game/GameData";
import {territoryManager} from "../../game/TerritoryManager";
import {TerritoryRenderingManager} from "../manager/TerritoryRenderingManager";
import {getSetting, registerSettingListener} from "../../util/settings/UserSettingManager";
import {registerTransactionExecutor} from "../../game/transaction/TransactionExecutors";
import {TerritoryTransaction} from "../../game/transaction/TerritoryTransaction";
import {gameRenderer, rendererContextGameplay, renderingContextInit} from "../GameRenderer";
import {clientPlayer, playerManager} from "../../game/player/PlayerManager";
import {mapGridLookupVertexShader, territoryRenderingFragmentShader} from "../shader/ShaderManager";

//@module renderer

/**
 * Territory renderer.
 * Renders territory colors on the map (e.g. player territories).
 * @internal
 */
class TerritoryRenderer extends CachedLayer {
	readonly manager: TerritoryRenderingManager = new TerritoryRenderingManager();
	private program: WebGLProgram;
	private vao: WebGLVertexArrayObject;
	private uniforms: WebGLUniforms<"size" | "palette_data">;
	private palette?: WebGLTexture;
	private owners?: WebGLTexture;
	private tileBuffer: WebGLBuffer;
	private updateBuffer: WebGLBuffer;

	override setup(context: GameGLContext) {
		super.setup(context);
		this.program = context.requireProgram(mapGridLookupVertexShader, territoryRenderingFragmentShader, "Territory renderer failed to init");
		this.tileBuffer = context.createBuffer();
		this.updateBuffer = context.createBuffer();
		this.vao = context.createVertexArray(this.program, {name: "pos", buffer: this.tileBuffer, size: 1, type: WebGL2RenderingContext.UNSIGNED_INT, asInt: true}, {name: "id", buffer: this.updateBuffer, size: 1, type: WebGL2RenderingContext.UNSIGNED_INT, asInt: true});
		this.uniforms = context.loadUniforms(this.program, "size", "palette_data");
	}

	override init(context: GameGLContext): void {
		super.init(context);
		this.manager.clear();
		this.updatePalette(getSetting("theme"));
		this.resizeCanvas(gameMap.width, gameMap.height, true);
		// Write ownership and colour together. The exact IDs keep borders
		// between players who happen to have similar or identical colours.
		const gl = context.raw;
		if (this.owners) context.deleteTexture(this.owners);
		gl.pixelStorei(gl.UNPACK_ALIGNMENT,2);
		this.owners = context.createTexture(gameMap.width,gameMap.height,territoryManager.tileOwners,{
			internalFormat:gl.R16UI,format:gl.RED_INTEGER,type:gl.UNSIGNED_SHORT
		});
		gl.pixelStorei(gl.UNPACK_ALIGNMENT,4);
		context.bindFramebuffer(this.framebuffer);
		gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT1,gl.TEXTURE_2D,this.owners,0);
		gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
		context.resetFramebuffer();
	}

	updatePalette(theme: GameTheme): void {
		const colors = new Uint8Array(65536 * 2 * 4);
		for (const player of playerManager.getPlayers()) {
			const territoryColor = theme.getTerritoryColor(player.baseColor, player === clientPlayer).toRGB();
			const borderColor = theme.getBorderColor(player.baseColor, player === clientPlayer).toRGB();
			colors[player.id * 4] = territoryColor.r;
			colors[player.id * 4 + 1] = territoryColor.g;
			colors[player.id * 4 + 2] = territoryColor.b;
			colors[player.id * 4 + 3] = territoryColor.a * 255;
			colors[65536 * 4 + player.id * 4] = borderColor.r;
			colors[65536 * 4 + player.id * 4 + 1] = borderColor.g;
			colors[65536 * 4 + player.id * 4 + 2] = borderColor.b;
			colors[65536 * 4 + player.id * 4 + 3] = borderColor.a * 255;
		}
		if (this.palette) this.context.deleteTexture(this.palette);
		this.palette = this.context.createTexture(256, 512, colors, {internalFormat: WebGL2RenderingContext.RGBA, format: WebGL2RenderingContext.RGBA});
	}

	protected override release() {
		super.release();
		if (this.palette) this.context.deleteTexture(this.palette);
		if (this.owners) this.context.deleteTexture(this.owners);
		delete this.palette;
		delete this.owners;
		this.manager.clear(true);
		if (this.initialized) {
			// A full map import can leave multi-megabyte stores on the VAO.
			const gl = this.context.raw;
			for (const buffer of [this.tileBuffer, this.updateBuffer]) {
				gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
				gl.bufferData(gl.ARRAY_BUFFER, 0, gl.DYNAMIC_DRAW);
			}
		}
	}

	override render(context: GameGLContext) {
		if (!this.palette || !this.owners) return;
		if (this.manager.count > 0) {
			this.context.bind(this.program, this.vao, this.framebuffer);
			this.context.stopBlend();
			this.context.viewport(gameMap.width, gameMap.height);
			this.context.bindTexture(this.palette, 0);

			this.uniforms.set2i("size", gameMap.width, gameMap.height);
			this.uniforms.set1i("palette_data", 0);

			this.context.bufferData(this.tileBuffer, this.manager.tiles, WebGL2RenderingContext.DYNAMIC_DRAW);
			this.context.bufferData(this.updateBuffer, this.manager.updates, WebGL2RenderingContext.DYNAMIC_DRAW);

			this.context.drawPoints(this.manager.count);

			this.context.startBlend();
			this.context.viewport();
			this.context.resetFramebuffer();
			this.manager.clear();
		}
		super.render(context, {terrain:mapRenderer.texture,owners:this.owners,palette:this.palette});
	}
}

export const territoryRenderer = new TerritoryRenderer();

renderingContextInit.register(id => id === rendererContextGameplay && gameRenderer.registerLayer(territoryRenderer, 10));

registerSettingListener("theme", territoryRenderer.manager.forceRepaint.bind(territoryRenderer.manager));

registerTransactionExecutor(TerritoryTransaction, function (this: TerritoryTransaction) {
	//TODO: this needs to be less magical for clearing
	if (this.attacker) {
		territoryRenderer.manager.paintTiles(this.borderData.territory, this.attacker.id);
		territoryRenderer.manager.paintBorderTiles(this.borderData.attacker, this.attacker.id);
	} else {
		territoryRenderer.manager.clearTiles(this.tiles);
	}

	if (this.defendant) {
		territoryRenderer.manager.paintBorderTiles(this.borderData.defender, this.defendant.id);
	}
});
