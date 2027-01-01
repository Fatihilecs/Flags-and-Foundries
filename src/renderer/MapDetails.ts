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
	private camera = "";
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
		const camera = [map.longitude,map.latitude,map.radius,map.pitch,map.centerX,map.centerY].join("/");
		if(camera === this.camera) return this.candidates;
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
