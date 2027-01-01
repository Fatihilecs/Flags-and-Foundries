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
/** Ordered WebGL uploads. Multiple transactions may touch one tile before
 * the next frame. Keep their order and avoid boxing or copying each update. */
export class TileUpdates {
	private positions = new Uint32Array(1024);
	private values = new Uint32Array(1024);
	count = 0;

	get tiles() { return this.positions.subarray(0, this.count); }
	get updates() { return this.values.subarray(0, this.count); }

	push(tile: number, value: number) {
		if (this.count === this.positions.length) this.resize(this.count * 2);
		this.positions[this.count] = tile;
		this.values[this.count++] = value;
	}

	private resize(length: number) {
		const positions = new Uint32Array(length), values = new Uint32Array(length);
		if (this.count) {
			positions.set(this.positions);
			values.set(this.values);
		}
		this.positions = positions;
		this.values = values;
	}

	clear(release = false) {
		this.count = 0;
		// Drop one-off buffers used during a full country import or theme switch.
		const limit = release ? 1024 : 65536;
		if (this.positions.length > limit) this.resize(limit);
	}
}
