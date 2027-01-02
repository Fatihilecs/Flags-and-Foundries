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
import {clips, type Cue} from "./Sprites";
import {ramp, Score} from "./Score";
import type {Track} from "./Director";

export const volumeDefaults = {master: 80, music: 67, combat: 73, ambient: 47, ui: 72};
export type Channel = keyof typeof volumeDefaults;
export type Pack = (typeof clips)[Cue][0];
const key = "ff.iii.audio";
const buses = {desk: "ui", orders: "ui", battle: "combat", landscape: "ambient"} as const;
export function readVolumes(json: string | null) {
	const values = {...volumeDefaults};
	try {
		const stored: unknown = JSON.parse(json ?? "{}");
		if (!stored || typeof stored !== "object" || Array.isArray(stored)) return values;
		const saved = stored as Record<string, unknown>;
		for (const name of Object.keys(values) as Channel[]) {
			const v = saved[name];
			if (typeof v === "number" && Number.isFinite(v))
				values[name] = Math.min(100, Math.max(0, Math.round(v)));
		}
	} catch {
		/* Keep the defaults. */
	}
	return values;
}

type Graph = {
	ctx: AudioContext;
	gain: Record<Channel, GainNode>;
	score: Score;
};
type Loop = {node: AudioBufferSourceNode; gain: GainNode};
const mix = {master: 0.87, music: 0.97, combat: 0.73, ambient: 0.29, ui: 0.53};
export class Mixer {
	readonly levels = {...volumeDefaults};
	enabled = false;
	track: Track = "menu";
	pinned: Track | undefined;
	onEnd = () => {};
	private graph: Graph | undefined;
	private unlocked = false;
	private away = false;
	private finished = false;
	private paused = false;
	private revision = 0;
	private readonly buffers = new Map<Pack, Promise<AudioBuffer | undefined>>();
	private readonly failures = new Map<Pack, number>();
	private readonly chosen = new Map<Cue, number>();
	private readonly last = new Map<Cue, number>();
	private readonly active = new Set<AudioBufferSourceNode>();
	private readonly beds = new Map<"wind" | "sea", Loop>();
	private bedGeneration = 0;
	private booted = false;
	private inGame = false;

	install() {
		if (this.booted) return;
		this.booted = true;
		try {
			Object.assign(this.levels, readVolumes(localStorage.getItem(key)));
		} catch {
			/* Private browser session. */
		}
		const unlock = (event: Event) => {
			if (!event.isTrusted || document.hidden) return;
			this.unlocked = true;
			if (!this.graph || this.graph.ctx.state !== "running" || this.graph.score.needsGesture) this.sync();
		};
		for (const name of ["pointerup", "keydown", "click"]) document.addEventListener(name, unlock, true);
		document.addEventListener("visibilitychange", () => this.sync());
		window.addEventListener("pagehide", () => {
			this.away = true;
			this.sync();
		});
		window.addEventListener("pageshow", () => {
			this.away = false;
			this.sync();
		});
	}

	get audible() {
		return !!(this.unlocked && this.enabled && this.levels.master && !this.away && !document.hidden);
	}

	get current() {
		return this.pinned ?? this.track;
	}

	private connect(): Graph {
		const ctx = new AudioContext({latencyHint: "interactive"});
		const gain = {
			master: ctx.createGain(),
			music: ctx.createGain(),
			combat: ctx.createGain(),
			ambient: ctx.createGain(),
			ui: ctx.createGain(),
		};
		for (const channel of [gain.music, gain.ui, gain.combat, gain.ambient]) channel.connect(gain.master);
		const guard = ctx.createDynamicsCompressor();
		guard.threshold.value = -6;
		guard.knee.value = 4;
		guard.ratio.value = 10;
		guard.attack.value = 0.003;
		guard.release.value = 0.2;
		gain.master.gain.value = 0;
		gain.master.connect(guard).connect(ctx.destination);
		const score = new Score(ctx, gain.music, () => {
			if (this.pinned) score.play(this.pinned, 0.5, true);
			else this.onEnd();
		});
		return {ctx, gain, score};
	}

	private applyLevel(name: Channel) {
		if (!this.graph) return;
		const attenuation = this.paused && name === "music" ? 0.42 : 1;
		ramp(this.graph.gain[name], mix[name] * Math.pow(this.levels[name] / 100, 1.45) * attenuation);
	}

	private sync() {
		if (!this.audible) {
			if (this.graph) {
				this.clearEffects();
				this.graph.score.silence(!this.enabled || !this.levels.master);
				void this.graph.ctx.suspend().catch(() => {});
			}
			return;
		}
		try {
			this.graph ??= this.connect();
			for (const channel of Object.keys(this.levels) as Channel[]) this.applyLevel(channel);
			const {ctx} = this.graph;
			if (ctx.state !== "running") void ctx.resume().catch(() => {});
			this.music();
			this.warm();
		} catch {
			/* Gameplay is independent of device audio availability. */
		}
	}

	setEnabled(enabled: boolean) {
		if (enabled === this.enabled) return;
		this.enabled = enabled;
		this.sync();
	}

	setLevel(name: Channel, value: number) {
		if (!Number.isFinite(value)) return;
		const old = this.levels[name];
		this.levels[name] = Math.max(0, Math.min(100, Math.round(value)));
		this.applyLevel(name);
		if ((old === 0) !== (this.levels[name] === 0)) {
			if (name === "master") this.sync();
			else if (name === "music") this.music();
			else if (name === "ambient" && !value) this.stopBeds();
			if (value) this.warm();
		}
	}

	save() {
		try {
			localStorage.setItem(key, JSON.stringify(this.levels));
		} catch {
			/* Session only. */
		}
	}

	select(track?: Track) {
		this.pinned = track;
		this.music(true);
	}

	setTrack(track: Track, restart = false) {
		if (!restart && track === this.track) return;
		this.track = track;
		this.finished = false;
		if (!this.pinned) this.music(restart);
	}

	end() {
		this.finished = true;
	}

	private music(restart = false) {
		window.dispatchEvent(new Event("scorechange"));
		if (!this.graph || !this.audible) return;
		if (!this.levels.music || (this.finished && !this.pinned)) this.graph.score.silence(!this.levels.music);
		else this.graph.score.play(this.current, this.pinned ? 0.65 : restart ? 1.6 : 3.2, restart);
	}

	setPaused(value: boolean) {
		this.paused = value;
		this.applyLevel("music");
		if (value) this.clearEffects();
	}

	scene(inGame: boolean) {
		this.inGame = inGame;
		this.setPaused(false);
		this.clearEffects();
		if (!inGame) {
			for (const pack of ["landscape", "battle", "orders"] as const) this.buffers.delete(pack);
		}
		this.warm();
	}

	private warm() {
		if (!this.audible || !this.graph) return;
		if (this.levels.ui) void this.buffer("desk");
		if (this.inGame) {
			if (this.levels.combat) void this.buffer("battle");
			if (this.levels.ui) void this.buffer("orders");
		}
	}

	private buffer(pack: Pack) {
		const existing = this.buffers.get(pack);
		if (existing) return existing;
		const ctx = this.graph?.ctx;
		if (!ctx || performance.now() < (this.failures.get(pack) ?? 0)) return Promise.resolve(undefined);
		const request = fetch("./audio/" + pack + ".mp3")
			.then((response) => {
				if (!response.ok) throw Error("Unavailable effect bank");
				return response.arrayBuffer();
			})
			.then((data) => ctx.decodeAudioData(data))
			.catch(() => {
				if (this.buffers.get(pack) === request) {
					this.failures.set(pack, performance.now() + 15000);
					this.buffers.delete(pack);
				}
				return undefined;
			});
		this.buffers.set(pack, request);
		return request;
	}

	// Vary the take without touching the seeded simulation or its random stream.
	play(cue: Cue, level = 1, pan = 0, cooldown = 90) {
		const graph = this.graph;
		const [pack, takes] = clips[cue];
		const channel = buses[pack];
		if (!graph || !this.audible || !this.levels[channel] || (this.paused && pack !== "desk")) return;
		const start = performance.now();
		if (start - (this.last.get(cue) ?? -Infinity) < cooldown || level <= 0.001) return;
		this.last.set(cue, start);
		const revision = this.revision;
		void this.buffer(pack)
			.then((buffer) => {
				if (
					!buffer ||
					revision !== this.revision ||
					!this.audible ||
					!this.levels[channel] ||
					performance.now() - start > (pack === "desk" ? 480 : 1100) ||
					this.active.size >= (cue === "alarm" ? 11 : pack === "desk" ? 10 : 8)
				)
					return;
				const {ctx, gain} = graph;
				const index = ((this.chosen.get(cue) ?? -1) + 1) % takes.length;
				this.chosen.set(cue, index);
				const [offset, length] = takes[index];
				const source = ctx.createBufferSource();
				source.buffer = buffer;
				const volume = ctx.createGain();
				volume.gain.value = level;
				source.connect(volume);
				if (pan && ctx.createStereoPanner) {
					const stereo = ctx.createStereoPanner();
					stereo.pan.value = Math.max(-1, Math.min(1, pan));
					volume.connect(stereo).connect(gain[channel]);
				} else volume.connect(gain[channel]);
				this.active.add(source);
				source.onended = () => {
					this.active.delete(source);
					source.disconnect();
					volume.disconnect();
				};
				source.start(0, offset, length);
			})
			.catch(() => {});
	}

	private stopBeds() {
		this.bedGeneration++;
		for (const {node, gain} of this.beds.values()) {
			ramp(gain, 0, 0.12);
			node.stop(node.context.currentTime + 0.13);
		}
		this.beds.clear();
	}

	private clearEffects() {
		this.revision++;
		for (const source of this.active) source.stop();
		this.active.clear();
		this.last.clear();
		this.stopBeds();
	}

	landscape(zoom: number, ocean: number) {
		const graph = this.graph;
		if (!graph || !this.audible || !this.levels.ambient || this.paused || !this.inGame) return;
		const distance = Math.min(1, Math.max(0, (zoom - 0.88) / 5));
		if (!distance) {
			this.stopBeds();
			return;
		}
		const generation = ++this.bedGeneration;
		void this.buffer("landscape")
			.then((buffer) => {
				if (!buffer || generation !== this.bedGeneration) return;
				for (const name of ["wind", "sea"] as const) {
					let loop = this.beds.get(name);
					if (!loop) {
						const node = graph.ctx.createBufferSource(),
							gain = graph.ctx.createGain();
						node.buffer = buffer;
						const [offset, length] = clips[name][1][0];
						node.loop = true;
						node.loopStart = offset;
						node.loopEnd = offset + length;
						gain.gain.value = 0;
						node.connect(gain).connect(graph.gain.ambient);
						node.start(0, offset);
						loop = {node, gain};
						this.beds.set(name, loop);
					}
					ramp(loop.gain, distance * (name === "sea" ? ocean : 1 - 0.83 * ocean), 0.68);
				}
			})
			.catch(() => {});
	}
}

export const mixer = new Mixer();
