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
		if (next.track !== track) media.src = "/audio/" + track + ".mp3";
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
