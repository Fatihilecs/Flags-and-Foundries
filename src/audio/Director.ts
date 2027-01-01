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
