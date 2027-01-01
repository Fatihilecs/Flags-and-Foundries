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
import {average, graph, timing} from "./FrameStats";
import {GpuTimer} from "./GpuTimer";
import type {GameGLContext} from "../renderer/GameGLContext";

/** JS heap is browser-specific and excludes textures and native allocations. */
export function heapMiB() {
	const bytes = (performance as Performance & {memory?: {usedJSHeapSize: number}}).memory?.usedJSHeapSize;
	return bytes && Number.isFinite(bytes) ? bytes / 1048576 : null;
}

class Profiler {
	private timer: GpuTimer | undefined;
	private stamp = -1;
	private start = 0;
	private origin = -1;
	get elapsed() { return this.stamp - this.origin; }
	private gpu: number[] = [];
	private cpu: number[] = [];
	private ticks: number[] = [];
	private intervals: number[] = [];
	private calls = 0;
	private triangles = 0;
	private objects = 0;
	private peak = 0;
	private nextMemory = 0;
	private width = 0;
	private height = 0;
	private boundaries: number[] = [];
	recording = false;
	active = false;

	startRun() {
		this.reset();
		this.recording = true;
	}

	phase() {
		this.boundaries.push(this.intervals.length);
	}

	tick(start: number) {
		const ms = performance.now() - start;
		if (this.active && ms >= 0) this.ticks.push(ms);
	}

	begin(ctx: GameGLContext, now: number) {
		this.active = true;
		this.timer ??= new GpuTimer(ctx.raw);
		const ms = this.timer.begin(now);
		if (ms !== undefined && Number.isFinite(ms) && ms > 0) this.gpu.push(ms);
		this.start = performance.now();
	}

	end(ctx: GameGLContext, now: number) {
		this.timer?.end();
		if (this.stamp >= 0 && now > this.stamp) {
			this.intervals.push(now - this.stamp);
			this.cpu.push(performance.now() - this.start);
			this.calls += ctx.calls;
			this.triangles += ctx.triangles;
			this.objects += ctx.objects;
		}
		if (now >= this.nextMemory) {
			this.peak = Math.max(this.peak, heapMiB() ?? 0);
			this.nextMemory = now + 1000;
		}
		this.width = ctx.raw.canvas.width;
		this.height = ctx.raw.canvas.height;
		if (this.origin < 0) this.origin = now;
		this.stamp = now;
		// Bound the live meter even if it stays on for hours.
		if (!this.recording) {
			if (this.intervals.length > 1200) {
				this.intervals.splice(0, 600);
				this.cpu.splice(0, 600);
			}
			if (this.ticks.length > 400) this.ticks.splice(0, 200);
			if (this.gpu.length > 48) this.gpu.splice(0, 24);
		}
	}

	recent() {
		let span = 0, i = this.intervals.length;
		while (i && span < 5000) span += this.intervals[--i];
		const times = this.intervals.slice(i);
		return {stats: timing(times), gpu: average(this.gpu.slice(-10)), cpu: average(this.cpu.slice(i)),
			simulation: average(this.ticks.slice(-80)), heap: heapMiB(), graph: graph(times, 5)};
	}

	report() {
		const stats = timing(this.intervals), count = stats.frames || 1;
		const boundaries = [0, ...this.boundaries, this.intervals.length];
		const phases = boundaries.slice(1).map((end, i) => timing(this.intervals.slice(boundaries[i], end)));
		return {stats, phases, graph: graph(this.intervals, 60), calls: this.calls / count,
			objects: this.objects / count, triangles: this.triangles / count, width: this.width, height: this.height,
			gpu: average(this.gpu), gpuSamples: this.gpu.length, cpu: average(this.cpu), heap: this.peak || null,
			simulation: average(this.ticks), ticks: this.ticks.length};
	}

	reset() {
		this.active = this.recording = false;
		this.timer?.dispose();
		this.timer = undefined;
		this.stamp = this.origin = -1;
		this.cpu.length = this.gpu.length = this.ticks.length = this.intervals.length = this.boundaries.length = 0;
		this.peak = this.nextMemory = this.objects = this.calls = this.triangles = this.width = this.height = 0;
	}
}

export const profiler = new Profiler();
export type Report = ReturnType<Profiler["report"]>;
