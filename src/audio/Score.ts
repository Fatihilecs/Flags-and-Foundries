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
import type {Track} from "./Director";

export function ramp(gain: GainNode, target: number, length = 0.045) {
	const now = gain.context.currentTime;
	const param = gain.gain;
	if (typeof param.cancelAndHoldAtTime === "function") param.cancelAndHoldAtTime(now);
	else {
		const current = param.value;
		param.cancelScheduledValues(now);
		param.setValueAtTime(current, now);
	}
	param.linearRampToValueAtTime(target, now + length);
}

type Deck = {
	media: HTMLAudioElement;
	volume: GainNode;
	track: Track | undefined;
	stop: number;
};

// The browser streams compressed tracks. Never allocate multi-minute PCM AudioBuffers.
export class Score {
	private readonly decks: Deck[];
	needsGesture = false;
	private playing: Deck | undefined;
	private pending: Deck | undefined;
	private generation = 0;
	private readonly bookmarks = new Map<Track, number>();
	private blockedUntil = 0;
	private blockedTrack: Track | undefined;
	constructor(ctx: AudioContext, output: GainNode, ended: () => void) {
		this.decks = [0, 1].map(() => {
			const media = new Audio();
			media.preload = "none";
			const volume = ctx.createGain();
			volume.gain.value = 0;
			ctx.createMediaElementSource(media).connect(volume).connect(output);
			media.onended = () => {
				if (this.playing?.media === media && !this.pending) ended();
			};
			return {media, volume, track: undefined, stop: 0};
		});
	}

	private pause(deck: Deck) {
		clearTimeout(deck.stop);
		deck.media.pause();
		if (deck.track && deck.media.currentTime > 3 && deck.media.duration - deck.media.currentTime > 14)
			this.bookmarks.set(deck.track, deck.media.currentTime);
		else if (deck.track) this.bookmarks.delete(deck.track);
	}

	silence(release = false) {
		this.generation++;
		this.pending = this.playing = undefined;
		for (const deck of this.decks) {
			this.pause(deck);
			ramp(deck.volume, 0, 0.01);
			if (release && deck.track) {
				deck.media.removeAttribute("src");
				deck.media.load();
				deck.track = undefined;
			}
		}
		this.needsGesture = false;
	}

	play(track: Track, fade: number, restart = false) {
		if (this.pending?.track === track) return;
		if (this.blockedTrack === track && performance.now() < this.blockedUntil) return;
		if (this.pending) {
			this.generation++;
			this.pause(this.pending);
			this.pending = undefined;
		}
		if (!restart && this.playing?.track === track && !this.playing.media.paused) return;
		const active = this.playing;
		const next =
			this.decks.find((d) => d !== active && d.track === track) ?? this.decks.find((d) => d !== active);
		if (!next) return;
		const serial = ++this.generation;
		this.pending = next;
		this.pause(next);
		const {media, volume} = next;
		volume.gain.cancelScheduledValues(0);
		volume.gain.value = 0;
		if (next.track !== track) media.src = "./audio/" + track + ".mp3";
		next.track = track;
		const offset = restart ? 0 : (this.bookmarks.get(track) ?? 0);
		media.currentTime = offset;
		// Keep the previous music until the replacement actually starts.
		const failed = (error: unknown) => {
			if (serial !== this.generation) return;
			this.pending = undefined;
			if (error instanceof DOMException && error.name === "NotAllowedError") {
				this.needsGesture = true;
				return;
			}
			this.blockedTrack = track;
			this.blockedUntil = performance.now() + 5000;
		};
		media.play().then(() => {
			if (serial !== this.generation) return;
			this.blockedTrack = this.pending = undefined;
			this.needsGesture = false;
			this.playing = next;
			ramp(volume, 1, active ? fade : 0.45);
			if (active) {
				ramp(active.volume, 0, fade);
				active.stop = window.setTimeout(() => this.pause(active), 1000 * fade + 60);
			}
		}, failed);
	}
}
