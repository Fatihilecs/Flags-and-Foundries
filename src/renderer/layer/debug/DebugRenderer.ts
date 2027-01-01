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
import type {GameGLContext} from "../../GameGLContext";
import type {RendererLayer} from "../RendererLayer";
import {CachedLayer} from "../CachedLayer";
import {gameMap} from "../../../game/GameData";
import {registerSettingListener} from "../../../util/settings/UserSettingManager";
import {gameRenderer, rendererContextGameplay, renderingContextInit} from "../../GameRenderer";

//@module renderer-debug

/**
 * Debug renderer.
 * Renders debug information on the map if toggled.
 * @internal
 */
class DebugRenderer extends CachedLayer {
	private readonly mapLayers: RendererLayer[] = [];
	private readonly liveLayers: RendererLayer[] = [];

	/**
	 * Updates the layers to be rendered by the debug renderer.
	 * @param layers layers to be rendered
	 */
	updateLayers(layers: DebugRendererLayer[]): void {
		this.mapLayers.length = 0;
		this.liveLayers.length = 0;
		if (this.context) {
			layers.forEach(layer => layer.init(this.context));
			this.context.bindFramebuffer(this.framebuffer);
			this.context.raw.clearBufferfv(WebGL2RenderingContext.COLOR, 0, [0, 0, 0, 0]);
			this.context.viewport(gameMap.width, gameMap.height);
		}
		for (const layer of layers) {
			if (layer.useCache) {
				this.mapLayers.push(layer);
				if (this.context) layer.render(this.context);
			} else {
				this.liveLayers.push(layer);
			}
		}
		if (this.context) {
			this.context.resetFramebuffer();
			this.context.viewport();
		}
	}

	override render(context: GameGLContext) {
		if (this.mapLayers.length !== 0) super.render(context);
		this.liveLayers.forEach(layer => layer.render(context));
	}

	override init(context: GameGLContext): void {
		super.init(context);
		this.resizeCanvas(gameMap.width, gameMap.height, true);
		this.mapLayers.forEach(layer => layer.init(context));
		this.liveLayers.forEach(layer => layer.init(context));
		context.bindFramebuffer(this.framebuffer);
		this.context.viewport(gameMap.width, gameMap.height);
		this.mapLayers.forEach(layer => layer.render(context));
		context.resetFramebuffer();
		context.viewport();
	}
}

export const debugRenderer = new DebugRenderer();

renderingContextInit.register(id => id === rendererContextGameplay && gameRenderer.registerLayer(debugRenderer, 50));

registerSettingListener("debug-renderer", (_, obj) => debugRenderer.updateLayers(obj.getEnabledOptions()));

export type DebugRendererLayer = {
	useCache: boolean;
} & RendererLayer;
