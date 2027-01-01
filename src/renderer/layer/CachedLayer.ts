import type {GameGLContext} from "../GameGLContext";
import {BaseRendererLayer} from "./BaseRendererLayer";
import {GlobeSurface, type SurfaceLayers} from "../GlobeSurface";

let surface: GlobeSurface;

/** Cache each layer in tile space. Project terrain and ownership together in one pass. */
export abstract class CachedLayer extends BaseRendererLayer {
	texture: WebGLTexture;
	framebuffer: WebGLFramebuffer;

	setup(context: GameGLContext) {
		surface ??= new GlobeSurface(context);
	}

	protected resizeCanvas(width: number, height: number, transparent: boolean = false) {
		const gl = this.context.raw;
		if (this.texture) this.context.deleteTexture(this.texture, this.framebuffer);
		const format = transparent ? gl.RGBA : gl.RGB;
		this.texture = this.context.createTexture(width, height, null, {minFilter: gl.LINEAR, internalFormat: format, format});
		this.framebuffer = this.context.createFramebuffer(this.texture);
		this.context.resetFramebuffer();
	}

	render(_context: GameGLContext, layers?: SurfaceLayers): void {
		surface.render(this.texture, layers);
	}
}
