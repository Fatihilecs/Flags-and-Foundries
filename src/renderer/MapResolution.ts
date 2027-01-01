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
/** Aim for a 33.3ms frame. Scale only the surface, never the HUD or pointer space. */
export class MapResolution {
	constructor(private readonly software = false) {}
	private pressure = 0;
	private tier = 0;
	private healthy = 0;
	private lastFrame: number | undefined;
	private lastMove = -Infinity;
	private slow = 0;
	private moved = false;
	private still = 0;
	private preview = false;

	reset() {
		this.pressure = this.tier = this.healthy = this.slow = this.still = 0;
		this.lastFrame = undefined;
		this.lastMove = -Infinity;
		this.preview = this.moved = false;
	}

	get terrainScale() {
		const scale = [1,.8,.6,.45][this.tier];
		return this.preview ? Math.min(.5,scale*.65) : scale;
	}

	move() {
		this.moved = true;
	}

	/** Brief spikes and tab switches should not trigger allocations. Downgrade
	 * faster than we upgrade to avoid flipping back and forth at the limit. */
	frame(now: number, gesture = false, limit = 0) {
		const ms = now - (this.lastFrame ?? now);
		this.lastFrame = now;
		const previous = this.preview, tier = this.tier;
		if (ms > 0 && ms < 1000) {
			this.slow = ms > 35 ? Math.min(this.slow+1,3) : Math.max(0,this.slow-1);
			if (!gesture && !this.preview && !this.moved) {
				const late = ms > 35;
				const spare = ms < 25 || (limit === 30 && !late);
				this.pressure = Math.max(0,this.pressure + (late ? 1 : -.2));
				this.healthy = spare ? this.healthy+1 : 0;
				if (this.pressure >= 12 && this.tier < 3) {
					this.tier++;
					this.pressure = this.healthy = 0;
				} else if (this.tier && this.healthy >= 72) {
					this.tier--;
					this.pressure = this.healthy = 0;
				}
				this.pressure = Math.min(12,this.pressure);
			}
		}
		if (this.moved) {
			this.moved = false;
			this.still = 0;
			this.lastMove = now;
			if (this.slow >= 2) this.preview = true;
		} else if (this.preview && !gesture && ++this.still >= 2 && now-this.lastMove >= 210) {
			this.preview = false;
		}
		return previous !== this.preview || tier !== this.tier;
	}

	density(width: number, height: number, deviceRatio: number) {
		const pixels = width*height;
		if (this.software) {
			const budget = [255000,210000,165000,135000][this.tier];
			return this.preview ? Math.min(.68,Math.sqrt(Math.min(160000,budget)/pixels)) :
				Math.min(.82,Math.sqrt(budget/pixels));
		}
		const full = Math.min(deviceRatio,[2,1,.85,.7][this.tier],
			Math.sqrt([2200000,530000,380000,270000][this.tier]/pixels));
		if (!this.preview) return full;
		return Math.min(full,Math.max(.7,Math.min(1,Math.sqrt(480000/pixels))));
	}
}

/** Use the browser's vsync clock. JS scheduling jitter must not cost an
 * extra refresh when a 30 Hz frame is due on a 60/90/120 Hz display. */
export class FrameClock {
	private next = 0;
	private limit = -1;

	due(time:number,limit:number) {
		if (!limit || limit !== this.limit) {
			this.limit = limit;
			this.next = time;
		}
		if (!limit) return true;
		const period = 1000/limit;
		if (time+.7 < this.next) return false;
		if (time-this.next >= period) this.next = time;
		this.next += period;
		return true;
	}
}
