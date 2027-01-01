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
import type {GameGLContext} from "./GameGLContext";

/** Full-resolution, pre-political land shading for a stationary close view.
 * Depth, waves, coast transitions and ownership are still evaluated live.
 * Keep the additional color and depth stores below 12 MiB. */
export class MaterialCache {
	private target: {width: number; height: number; color: WebGLTexture; depth: WebGLRenderbuffer; buffer: WebGLFramebuffer} | undefined;
	private supported: boolean | undefined;
	private previous = "";
	private cached = "";
	private streak = 0;

	constructor(private readonly ctx: GameGLContext) {}

	prepare(view: string, rasterize: () => void) {
		const gl = this.ctx.raw;
		const {width, height} = gl.canvas;
		const key = view + "/" + width + "/" + height;
		if (this.previous !== key) {
			this.previous = key;
			this.streak = 0;
			return false;
		}
		if (++this.streak < 3 || width * height > 1048576) return false;
		this.supported ??= this.ctx.floatTargets;
		if (!this.supported) return false;
		if (!this.target || this.target.width !== width || this.target.height !== height) {
			this.dispose();
			const depth = gl.createRenderbuffer();
			if (!depth) return false;
			gl.activeTexture(gl.TEXTURE13);
			const color = this.ctx.createTexture(width, height, null,
				{internalFormat: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT});
			const buffer = this.ctx.createFramebuffer(color);
			gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
			gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
			gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
			gl.bindRenderbuffer(gl.RENDERBUFFER, null);
			this.target = {width, height, color, depth, buffer};
			this.supported = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
			this.ctx.resetFramebuffer();
			if (!this.supported) {
				this.dispose();
				return false;
			}
		}
		if (this.cached !== key) {
			gl.activeTexture(gl.TEXTURE13);
			gl.bindTexture(gl.TEXTURE_2D, null);
			this.ctx.bindFramebuffer(this.target.buffer);
			gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, -1]);
			gl.clear(gl.DEPTH_BUFFER_BIT);
			rasterize();
			this.ctx.resetFramebuffer();
			this.cached = key;
		}
		this.ctx.bindTexture(this.target.color, 13);
		return true;
	}

	dispose() {
		if (!this.target) return;
		this.ctx.deleteTexture(this.target.color, this.target.buffer);
		this.ctx.raw.deleteRenderbuffer(this.target.depth);
		this.target = undefined;
		this.cached = "";
	}
}
