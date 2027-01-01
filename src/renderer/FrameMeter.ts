import {tr, locale} from "../i18n/Locale";
import type {GameGLContext} from "./GameGLContext";

/** Sample rendered frames, excluding rAF callbacks skipped by the FPS cap. */
export class FrameMeter {
	private panel?:HTMLDivElement;
	private start = -1;
	private frames = 0;
	private calls = 0;
	private triangles = 0;

	hide() {
		if (this.panel) this.panel.hidden = true;
		this.start = -1;
	}

	sample(now:number,ctx:GameGLContext,detail:boolean) {
		if (!this.panel) {
			this.panel = document.createElement("div");
			this.panel.id = "frameMeter";
			this.panel.hidden = true;
			document.body.append(this.panel);
		}
		if (this.start < 0 || document.hidden) {
			this.start = now;
			this.frames = this.calls = this.triangles = 0;
			return;
		}
		this.frames++;
		this.calls += ctx.calls;
		this.triangles += ctx.triangles;
		const elapsed = now-this.start;
		if (elapsed < 700) return;
		const ms = elapsed/this.frames;
		const {width,height} = ctx.raw.canvas;
		this.panel.textContent = (1000/ms).toFixed(1)+" FPS · "+ms.toFixed(1)+" ms" +
			(detail ? "\n"+width+"×"+height+" · "+Math.round(this.calls/this.frames)+tr(" çizim\n")+
				Math.round(this.triangles/this.frames).toLocaleString(locale)+tr(" üçgen/kare") : "");
		this.panel.hidden = false;
		this.start = now;
		this.frames = this.calls = this.triangles = 0;
	}
}
