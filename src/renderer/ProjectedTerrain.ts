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
