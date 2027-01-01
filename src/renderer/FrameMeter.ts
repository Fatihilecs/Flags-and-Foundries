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
import {profiler} from "../performance/Profiler";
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
		if (this.panel && !this.panel.hidden) this.panel.hidden = true;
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
		if (detail) {
			const recent = profiler.recent();
			const metric = (value: number | null, unit = " ms") => value === null ? "—" : value.toFixed(1) + unit;
			const trend = recent.graph.map(f => "▁▂▃▄▅▆▇█"[Math.min(7, Math.floor(f / 8))]).join("");
			this.panel.textContent += "\n" + tr("En yavaş %1") + " " + recent.stats.low.toFixed(1) + " · " + trend +
				"\nCPU " + metric(recent.cpu) + " · GPU " + metric(recent.gpu) +
				"\n" + tr("Simülasyon") + " " + metric(recent.simulation) + " · JS " + metric(recent.heap, " MiB") +
				"\n" + ctx.objects + " " + tr("3B nesne");
		}
		this.panel.hidden = false;
		this.start = now;
		this.frames = this.calls = this.triangles = 0;
	}
}
