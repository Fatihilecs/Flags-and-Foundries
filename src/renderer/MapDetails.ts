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
import {language} from "../i18n/Locale";
import type {GlobeProjection} from "../game/action/GlobeProjection";
import {pageSpan, regionBlend, visibleBlocks} from "./TerrainGrid";

export type Place = [x: number, y: number, priority: number, name: string, capital: number];

function folded(value: string) {
	return value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/ı/g,"i");
}

// Preserve the map's original lookup keys. Turkish display names can also
// be typed into search, with or without Turkish diacritics.
const placeNames = new Map([
	["Istanbul","İstanbul"], ["Tbilisi","Tiflis"], ["Geneva","Cenevre"], ["Athens","Atina"],
	["London","Londra"], ["Vienna","Viyana"], ["Rome","Roma"], ["Lisbon","Lizbon"],
	["Bucharest","Bükreş"], ["Baku","Bakü"], ["Sofia","Sofya"], ["Nicosia","Lefkoşa"],
	["Tehran","Tahran"], ["Damascus","Şam"], ["Baghdad","Bağdat"], ["Yerevan","Erivan"],
	["Cairo","Kahire"], ["Beirut","Beyrut"], ["Aleppo","Halep"], ["Mosul","Musul"],
	["Thessaloniki","Selanik"], ["Plovdiv","Filibe"], ["Belgrade","Belgrad"],
	["Icel","İçel"], ["Skopje","Üsküp"], ["Sevastopol","Sivastopol"], ["Sochi","Soçi"],
	["Kyiv","Kiev"], ["Moscow","Moskova"], ["Tabriz","Tebriz"], ["Jerusalem","Kudüs"]
]);
const localNames = new Map(Array.from(placeNames,([name,local]) => [folded(local),folded(name)]));
export function placeName(name: string) {
	return language === "tr" ? placeNames.get(name) ?? name : name;
}

/** Reuse the terrain's angular culling for settlement labels. Buckets store
 * indices into the priority-sorted list so overlapping names remain stable. */
export class CityIndex {
	private readonly buckets: number[][] = [];
	private readonly names: string[];
	private camera: number | string = -1;
	private view?: GlobeProjection;
	private candidates: Place[] = [];

	constructor(private readonly places: Place[], width: number) {
		this.names = places.map(([x,y,,name],i) => {
			const key = Math.floor(x/pageSpan)+Math.floor(y/pageSpan)*(width/pageSpan);
			(this.buckets[key] ??= []).push(i);
			return folded(name);
		});
	}

	search(text: string) {
		const query = folded(text.trim());
		if (!query) return [];
		const q = localNames.get(query) ?? query;
		const found: {index: number, score: number}[] = [];
		this.names.forEach((name,index) => {
			const offset = name.indexOf(q);
			if (offset >= 0) found.push({index,score: name === q ? -1 : offset});
		});
		return found.sort((a,b) => a.score-b.score || a.index-b.index).slice(0,4).map(r => this.places[r.index]);
	}

	visible(map: GlobeProjection) {
		const camera = map.revision ?? [map.longitude,map.latitude,map.radius,map.pitch,map.centerX,map.centerY].join("/");
		if (this.view === map && camera === this.camera) return this.candidates;
		this.view = map;
		this.camera = camera;
		const threshold = map.zoom * (map.width === map.height ? 1 : .42);
		const level = threshold > 12 ? 0 : threshold > 7 ? 1 : threshold > 4 ? 2 : threshold > 2.4 ? 3 : threshold > 1.8 ? 4 : 5;
		const visible: number[] = [];
		visibleBlocks(map,pageSpan,0,0,map.centerX*2,map.centerY*2,(x,y) => {
			const bucket = this.buckets[x/pageSpan + y/pageSpan * map.width/pageSpan];
			if (!bucket) return;
			for (const i of bucket) {
				if (this.places[i][2] < level) break;
				visible.push(i);
			}
		});
		return this.candidates = visible.sort((a,b) => a-b).map(i => this.places[i]);
	}
}

export function cityZoom(width: number, x: number, y: number) {
	if (width !== 2560) return 9.6;
	return 13 + 19*regionBlend(x,y,24);
}

export const mapDetails = {
	night: false,
	print: false,
	mode: 0, // Automatic, terrain, political
	closeOpacity: .65,
	winter: false,
	labels: true,
	civilizations:true,
	hudBoxes: [] as [number,number,number,number][],
	hudRevision: 0,
	countryRevision: 0,
	countryBoxes: [] as [number,number,number,number][],
	supply:false,
	cities: null as CityIndex | null,
	onPlacesChanged: null as (() => void) | null
};
