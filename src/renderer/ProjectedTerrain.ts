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

/** Camera-space terrain coordinates and depth only. Colour, ownership and
 * lighting are always sampled live. Keep at most one viewport on the GPU. */
export class ProjectedTerrain {
	private target: undefined | {width:number, height:number, uv:WebGLTexture, depth:WebGLTexture, buffer:WebGLFramebuffer};
	private previous = "";
	private cached = "";
	private disabled = false;

	constructor(private readonly ctx:GameGLContext) {}

	draw(camera:string, rasterize:()=>void) {
		const gl = this.ctx.raw;
		const {width,height} = gl.canvas;
		const key = camera + "/" + width + "/" + height;
		// Avoid allocating or refreshing during continuous camera motion.
		const stable = this.previous === key;
		this.previous = key;
		if (!stable || this.disabled || width*height > 2400000) return false;
		if (!this.target || this.target.width !== width || this.target.height !== height) {
			this.dispose();
			gl.activeTexture(gl.TEXTURE11);
			const uv = this.ctx.createTexture(width,height,null,{internalFormat:gl.RGBA8,format:gl.RGBA});
			const depth = this.ctx.createTexture(width,height,null,{
				internalFormat:gl.DEPTH_COMPONENT24,format:gl.DEPTH_COMPONENT,type:gl.UNSIGNED_INT
			});
			const buffer = this.ctx.createFramebuffer(uv);
			gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0);
			this.target = {width,height,uv,depth,buffer};
			this.disabled = gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE;
			this.ctx.resetFramebuffer();
			if (this.disabled) {
				this.dispose();
				return false;
			}
		}
		if (this.cached !== key) {
			// No texture feedback while writing the packed coordinates.
			gl.activeTexture(gl.TEXTURE11);
			gl.bindTexture(gl.TEXTURE_2D,null);
			gl.activeTexture(gl.TEXTURE12);
			gl.bindTexture(gl.TEXTURE_2D,null);
			this.ctx.bindFramebuffer(this.target.buffer);
			gl.disable(gl.DITHER);
			gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
			rasterize();
			gl.enable(gl.DITHER);
			this.ctx.resetFramebuffer();
			this.cached = key;
		}
		this.ctx.bindTexture(this.target.uv,11);
		this.ctx.bindTexture(this.target.depth,12);
		return true;
	}

	dispose() {
		if (!this.target) return;
		this.ctx.deleteTexture(this.target.uv,this.target.buffer);
		this.ctx.deleteTexture(this.target.depth);
		this.target = undefined;
		this.cached = "";
	}
}
