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
type TimerExtension = {TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number};

/** Sample one frame at a time. Never block on GPU completion. Discard
 * unfinished or invalidated queries on a context change, pause or quit. */
export class GpuTimer {
	private pending: WebGLQuery | null = null;
	private active = false;
	private next = 0;
	private readonly timer: TimerExtension | null;

	constructor(private readonly gl: WebGL2RenderingContext) {
		this.timer = gl.getExtension("EXT_disjoint_timer_query_webgl2") as TimerExtension | null;
	}

	begin(now: number) {
		const ext = this.timer, gl = this.gl;
		if (!ext || now < this.next || gl.isContextLost()) return;
		let ms: number | undefined;
		if (this.pending) {
			const ready = gl.getQueryParameter(this.pending, gl.QUERY_RESULT_AVAILABLE);
			const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
			if (!ready && !disjoint) {
				this.next = now + 64;
				return;
			}
			if (!disjoint) ms = gl.getQueryParameter(this.pending, gl.QUERY_RESULT) / 1000000;
			gl.deleteQuery(this.pending);
			this.pending = null;
		}
		this.next = now + 400;
		const query = gl.createQuery();
		if (query) {
			gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
			this.pending = query;
			this.active = true;
		}
		return ms;
	}

	end() {
		if (this.active && this.timer) this.gl.endQuery(this.timer.TIME_ELAPSED_EXT);
		this.active = false;
	}

	dispose() {
		this.end();
		if (this.pending) this.gl.deleteQuery(this.pending);
		this.pending = null;
	}
}
