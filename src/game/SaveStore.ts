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
import {captureMatch, type SavedMatch} from "./SaveGame";

export type View = {longitude: number; latitude: number; magnification: number; slider: number};
export type Slot = "manual" | "auto";
export type Summary = {slot: Slot; saved: number; map: string; country: string; tick: number};

let connection: Promise<IDBDatabase> | undefined;
function open() {
	return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
		const request = indexedDB.open("faf.matches", 1);
		request.onupgradeneeded = () => {
			request.result.createObjectStore("matches");
			request.result.createObjectStore("summary");
		};
		request.onerror = () => reject(request.error);
		request.onsuccess = () => {
			const db = request.result;
			db.onversionchange = () => {
				db.close();
				connection = undefined;
			};
			resolve(db);
		};
	}).catch((error) => {
		connection = undefined;
		throw error;
	}));
}

// The list never needs to deserialize the map. Metadata and match commit together.
export async function listMatches(): Promise<Summary[]> {
	const db = await open();
	return new Promise((resolve, reject) => {
		const q = db.transaction("summary").objectStore("summary").getAll();
		q.onsuccess = () => resolve(q.result);
		q.onerror = () => reject(q.error);
	});
}
export async function readMatch(slot: Slot): Promise<SavedMatch & {view?: View}> {
	const db = await open();
	return new Promise((resolve, reject) => {
		const q = db.transaction("matches").objectStore("matches").get(slot);
		q.onsuccess = () => (q.result ? resolve(q.result) : reject(Error("Missing save")));
		q.onerror = () => reject(q.error);
	});
}
export async function writeMatch(slot: Slot, valid: () => boolean, view: () => View) {
	const db = await open();
	if (!valid()) throw Error("Match closed");
	const data = {...captureMatch(), view: view()};
	const summary: Summary = {
		slot,
		saved: Date.now(),
		map: data.map,
		country: data.players[0].stats.name,
		tick: data.tick,
	};
	return new Promise<void>((resolve, reject) => {
		const tx = db.transaction(["matches", "summary"], "readwrite");
		tx.oncomplete = () => resolve();
		tx.onabort = () => reject(tx.error);
		try {
			tx.objectStore("matches").put(data, slot);
			tx.objectStore("summary").put(summary, slot);
		} catch (error) {
			tx.abort();
			reject(error);
		}
	});
}
