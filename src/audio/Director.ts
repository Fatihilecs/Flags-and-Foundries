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
// Wall-clock seconds keep musical phrases intact at different simulation speeds.
export const tracks = {
	menu: "Preview · menu",
	opening: "Preview · opening",
	diplomacy: "Preview · diplomacy",
	industry: "Preview · industry",
	peace: "Preview · peace",
	tension: "Preview · tension",
	war: "Preview · war",
	decline: "Preview · decline",
	victory: "Preview · victory",
	defeat: "Preview · defeat",
} as const;
export type Track = keyof typeof tracks;
export type Mood = "industry" | "diplomacy" | "tension" | "war";
const quiet: Track[] = ["peace", "industry", "diplomacy", "opening"];
const hold = {industry: 78, diplomacy: 60, tension: 40, war: 56};

export class Director {
	track: Track = "opening";
	private changed = 0;
	private high = 0;
	private recovering = false;
	private next = 0;
	private heat = 0;
	private lastBattle = -Infinity;
	private until = {war: 0, tension: 0, industry: 0, diplomacy: 0};

	constructor(now: number) {
		this.changed = now;
	}
	event(mood: Mood, now: number) {
		if (mood === "war") {
			// A single border skirmish builds tension. Sustained combat earns the march.
			if (now - this.lastBattle > 21) this.heat = 0;
			if (now - this.lastBattle > 1.5) {
				this.heat++;
				this.lastBattle = now;
			}
			this.until.tension = now + hold.tension;
			if (this.heat < 2) return;
		}
		this.until[mood] = now + hold[mood];
	}

	update(now: number, land: number, fronts: number, urgent: boolean, ended = false): Track {
		this.high = Math.max(land, this.high);
		const danger = urgent || fronts >= 2 || this.until.war > now;
		const underAttack = fronts > 0 || this.until.tension > now || danger;
		if (underAttack && this.high >= 100 && land < this.high * 0.44) this.recovering = true;
		if (land > this.high * 0.64 || !underAttack) this.recovering = false;
		const next = this.recovering
			? "decline"
			: danger
				? "war"
				: underAttack
					? "tension"
					: this.until.diplomacy > now
						? "diplomacy"
						: this.until.industry > now
							? "industry"
							: undefined;
		const age = now - this.changed;
		if (!ended && age < (urgent ? 3 : danger ? 12 : this.track === "opening" ? 25 : 34)) return this.track;
		let desired: Track | undefined = next;
		if (!desired && (ended || !quiet.includes(this.track))) {
			do desired = quiet[this.next++ % quiet.length];
			while (desired === this.track);
		}
		if (desired && (ended || desired !== this.track)) {
			this.changed = now;
			this.track = desired;
		}
		return this.track;
	}
}
