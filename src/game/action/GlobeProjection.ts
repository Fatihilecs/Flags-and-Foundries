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
const tau = 2 * Math.PI;
const clamp = (x: number, limit: number) => Math.max(-limit, Math.min(limit, x));
const wrap = (angle: number) => angle - tau * Math.floor(angle / tau + 0.5);

/**
 * Orthographic camera. Angles increase east and south, matching the tile grid.
 * Only World wraps. Regional maps occupy a bounded patch of the sphere.
 */
export class GlobeProjection {
	width: number;
	height: number;
	spanX: number;
	spanY: number;
	relief?: {pick: (x: number, y: number) => number, heightAt: (x: number, y: number) => number};
	longitude: number;
	latitude: number;
	radius: number;
	centerX: number;
	centerY: number;
	private baseRadius: number;

	reset(width: number, height: number, viewportWidth: number, viewportHeight: number) {
		this.pose++;
		this.width = width;
		this.height = height;
		const world = width === height * 2;
		this.spanX = world ? tau : 2.12 * width / Math.max(width, height);
		this.spanY = world ? Math.PI : 2.12 * height / Math.max(width, height);
		this.longitude = world ? 0.28 : 0;
		this.latitude = world ? -0.35 : 0;
		this.resize(viewportWidth, viewportHeight, 1);
	}

	resize(width: number, height: number, magnification = this.radius / this.baseRadius) {
		this.cachedRadius = -1;
		this.centerX = width / 2;
		this.centerY = height / 2;
		this.baseRadius = 0.425 * Math.min(width, height);
		this.radius = Math.min(this.baseRadius * magnification, 150 * this.width / this.spanX);
	}

	get magnification() { return this.radius / this.baseRadius; }

	get zoom() {
		return this.radius * Math.min(this.spanX / this.width, this.spanY / this.height);
	}

	/** Return an interpolation from the current camera to orbit or a specific tile. */
	flight(target?: {x: number, y: number, size: number, zoom?: number}) {
		const startRadius = this.radius, lon = this.longitude, lat = this.latitude;
		const endLon = target ? (target.x / this.width - 0.5) * this.spanX : lon;
		const endLat = target ? (target.y / this.height - 0.5) * this.spanY : lat;
		const endRadius = target?.zoom ? target.zoom * this.width / this.spanX : target ? this.baseRadius * Math.min(18, Math.max(2, 0.45 * this.width / (this.spanX * target.size))) : this.baseRadius;
		return (fraction: number) => {
			const t = fraction * fraction * (3 - 2 * fraction);
			this.longitude = wrap(lon + wrap(endLon - lon) * t);
			this.latitude = lat + (endLat - lat) * t;
			this.radius = startRadius * (endRadius / startRadius) ** t;
		};
	}

	// Intersect a screen ray with the front of the unit sphere, then undo pitch.
	private angles(x: number, y: number) {
		const u = (x - this.centerX) / this.radius;
		const v = (y - this.centerY) / this.radius - this.tilt;
		const depth = 1 - u * u - v * v;
		if (depth <= 0) return null;
		const z = Math.sqrt(depth);
		const s = Math.sin(this.viewLatitude), c = Math.cos(this.viewLatitude);
		return {
			lon: wrap(this.longitude + Math.atan2(u, z * c - v * s)),
			lat: Math.asin(clamp(v * c + z * s, 1))
		};
	}

	index(x: number, y: number): number {
		return this.relief ? this.relief.pick(x, y) : this.seaLevelIndex(x, y);
	}

	// Approximate environment probes never draw terrain or read GPU pixels.
	seaLevelIndex(x: number, y: number): number {
		const hit = this.angles(x, y);
		if (!hit) return -1;
		const col = Math.floor((hit.lon / this.spanX + 0.5) * this.width);
		const row = Math.floor((hit.lat / this.spanY + 0.5) * this.height);
		if (col < 0 || col >= this.width || row < 0 || row >= this.height) return -1;
		return row * this.width + col;
	}

	// Limit parallax at tactical zoom so narrow frontiers remain easy to target.
	get reliefScale() { return Math.min(this.radius, 1150 + Math.min(1800, Math.max(0, this.zoom - 4) * 96)); }
	maxPitch = 55;
	private cachedRadius = -1;
	private cachedPitch = 0;
	private cachedMax = 0;
	// Orbit around the centre ground point instead of the centre of the sphere.
	get pitch() {
		if (this.cachedRadius === this.radius && this.cachedMax === this.maxPitch) return this.cachedPitch;
		this.cachedRadius = this.radius;
		this.cachedMax = this.maxPitch;
		const t = Math.min(1, Math.max(0, (this.zoom - 3) / 12));
		const safe = Math.asin(Math.max(0, 1 - (Math.hypot(this.centerX,this.centerY)+110)/this.radius));
		return this.cachedPitch = Math.min(safe, this.maxPitch * Math.PI / 180 * t*t*(3-2*t));
	}
	get viewLatitude() { return this.latitude + this.pitch; }
	private tiltAngle = NaN;
	private tiltValue = 0;
	private view = NaN;
	private cosine = 1;
	private sine = 0;
	get tilt() {
		const angle = this.pitch;
		if (angle !== this.tiltAngle) {
			this.tiltAngle = angle;
			this.tiltValue = Math.sin(angle);
		}
		return this.tiltValue;
	}

	private pose = 0;
	private lastLon = NaN;
	private lastLat = NaN;
	private lastRadius = NaN;
	private lastPitch = NaN;
	private lastX = NaN;
	private lastY = NaN;
	/** A cheap camera cache key shared by terrain and object visibility. */
	get revision() {
		const pitch = this.pitch;
		if (this.lastLon !== this.longitude || this.lastLat !== this.latitude || this.lastRadius !== this.radius ||
			this.lastPitch !== pitch || this.lastX !== this.centerX || this.lastY !== this.centerY) {
			this.lastLon = this.longitude;
			this.lastLat = this.latitude;
			this.lastRadius = this.radius;
			this.lastPitch = pitch;
			this.lastX = this.centerX;
			this.lastY = this.centerY;
			this.pose++;
		}
		return this.pose;
	}

	project(x: number, y: number, seaLevel = false) {
		const lon = (x / this.width - 0.5) * this.spanX - this.longitude;
		const lat = (y / this.height - 0.5) * this.spanY;
		const view = this.viewLatitude;
		if (view !== this.view) {
			this.view = view;
			this.cosine = Math.cos(view);
			this.sine = Math.sin(view);
		}
		const c = this.cosine, s = this.sine, latitudeCos = Math.cos(lat);
		const u = latitudeCos * Math.sin(lon);
		const v = Math.sin(lat), z = latitudeCos * Math.cos(lon);
		const depth = v * s + z * c;
		if (depth <= 0) return null;
		const rise = seaLevel ? 0 : (this.relief?.heightAt(x, y) ?? 0) * this.reliefScale;
		const radius = this.radius + rise;
		return {x: this.centerX + radius * u, y: this.centerY + radius * (v * c - z * s) + this.radius * this.tilt, depth, rise};
	}

	// Keep the same surface point under a wheel or pinch gesture, including
	// when the pinch midpoint moves. Outside the disc, rotate by drag distance.
	transform(x: number, y: number, targetX: number, targetY: number, factor: number) {
		if (!Number.isFinite(factor) || factor <= 0) return;
		const anchor = this.angles(x, y);
		this.radius = Math.min(150 * this.width / this.spanX, Math.max(0.72 * this.baseRadius, this.radius * factor));
		const u = (targetX - this.centerX) / this.radius, v = (targetY - this.centerY) / this.radius - this.tilt;
		const depth = 1 - u * u - v * v;
		const limit = this.spanY / 2;
		if (anchor && depth > 0 && Math.abs(u) < Math.cos(anchor.lat)) {
			const z = Math.sqrt(depth);
			const a = Math.asin(clamp(Math.sin(anchor.lat) / Math.sqrt(1 - u * u), 1));
			const tilt = Math.atan2(v, z);
			// Choose the nearer solution when the far side of a pole is visible.
			const other = Math.sign(a) * Math.PI - a;
			const pitch = Math.abs(other - tilt - this.viewLatitude) < Math.abs(a - tilt - this.viewLatitude) ? other : a;
			this.latitude = clamp(pitch - tilt - this.pitch, limit);
			this.longitude = anchor.lon - Math.atan2(u, z * Math.cos(this.viewLatitude) - v * Math.sin(this.viewLatitude));
		} else {
			this.longitude += (x - targetX) / (this.radius * Math.max(0.2, Math.cos(this.viewLatitude)));
			this.latitude = clamp(this.latitude + (y - targetY) / this.radius, limit);
		}
		this.longitude = this.spanX === tau ? wrap(this.longitude) : clamp(this.longitude, this.spanX / 2);
	}
}
