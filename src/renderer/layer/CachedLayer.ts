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
import {gameQuitRegistry} from "../../game/Game";
import type {GameGLContext} from "../GameGLContext";
import {BaseRendererLayer} from "./BaseRendererLayer";
import {GlobeSurface, type SurfaceLayers} from "../GlobeSurface";

let surface: GlobeSurface;

/** Cache each layer in tile space. Project terrain and ownership together in one pass. */
export abstract class CachedLayer extends BaseRendererLayer {
	texture: WebGLTexture;
	framebuffer: WebGLFramebuffer;
	private allocated = false;

	constructor() {
		super();
		gameQuitRegistry.register(() => this.release());
	}

	protected release() {
		if (this.allocated) this.context.deleteTexture(this.texture, this.framebuffer);
		this.allocated = false;
	}

	setup(context: GameGLContext) {
		surface ??= new GlobeSurface(context);
	}

	protected resizeCanvas(width: number, height: number, transparent: boolean = false) {
		const gl = this.context.raw;
		if (this.allocated) this.context.deleteTexture(this.texture, this.framebuffer);
		const format = transparent ? gl.RGBA : gl.RGB;
		this.texture = this.context.createTexture(width, height, null, {minFilter: gl.LINEAR, internalFormat: format, format});
		this.framebuffer = this.context.createFramebuffer(this.texture);
		this.allocated = true;
		this.context.resetFramebuffer();
	}

	render(_context: GameGLContext, layers?: SurfaceLayers): void {
		surface.render(this.texture, layers);
	}
}
