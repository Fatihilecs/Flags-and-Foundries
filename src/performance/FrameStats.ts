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
/** Pure statistics, shared by the HUD and the reproducible 60 s run. */
export type Timing = {
	frames: number;
	duration: number;
	fps: number;
	low: number;
	p95: number;
	slow: number;
};

export function timing(times: readonly number[]): Timing {
	const ordered = times.filter(t => Number.isFinite(t) && t > 0).sort((a, b) => a - b);
	const frames = ordered.length;
	const duration = ordered.reduce((total, ms) => total + ms, 0);
	// 1% low is the reciprocal of the mean of the slowest 1% of frames.
	const count = Math.ceil(frames / 100);
	let tail = 0, slow = 0;
	for (let i = frames - count; i < frames; ++i) tail += ordered[i];
	for (const ms of ordered) if (ms > 50 + .1) slow++;
	return {
		frames, duration,
		fps: duration ? 1000 * frames / duration : 0,
		low: tail ? 1000 * count / tail : 0,
		p95: ordered[Math.ceil(frames * .95) - 1] ?? 0, slow,
	};
}

export function average(values: readonly number[]) {
	return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

/** Group by elapsed time, not frame count. A stall spans every second it
 * crosses instead of disappearing from an empty bucket. */
export function graph(times: readonly number[], seconds: number) {
	const frames = new Array<number>(seconds).fill(0);
	const span = new Array<number>(seconds).fill(0);
	let cursor = 0;
	for (const ms of times) {
		if (!(ms > 0) || !Number.isFinite(ms)) continue;
		const end = cursor + ms;
		while (cursor < end && cursor < seconds * 1000) {
			const index = Math.floor(cursor / 1000);
			const next = Math.min(end, (index + 1) * 1000);
			frames[index] += (next - cursor) / ms;
			span[index] += next - cursor;
			cursor = next;
		}
	}
	return frames.map((f, i) => span[i] ? f * 1000 / span[i] : 0);
}

export const caps = [0, 30, 45, 60] as const;

/** Allow the 16.7/33.3ms cadence of 45 FPS on 60 Hz screens. Never infer a
 * higher ceiling from a capped run or promise 30 when it was not sustained. */
export function recommend(total: Timing, phases: readonly Timing[], cap: number) {
	if (total.duration < 59000 || phases.some(p => !p.frames)) return 0;
	for (const fps of [60, 45, 30]) {
		if (cap && fps > cap) continue;
		if (total.fps < .97 * fps || total.low < fps * .55) continue;
		if (phases.some(p => p.fps < .91 * fps || p.p95 > (fps === 60 ? 21 : 37))) continue;
		return fps;
	}
	return 0;
}
