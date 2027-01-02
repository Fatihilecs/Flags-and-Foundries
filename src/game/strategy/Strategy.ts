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
import {tr} from "../../i18n/Locale";
import {dockAt} from "./Coast";
import {RangeGrid} from "./RangeGrid";
import {Supply} from "./Supply";
import {Land,type Spine} from "./Land";
import {Diplomacy, type Command} from "./Diplomacy";
import {defaults,type Match} from "./Match";
import {seaDelta,seaX} from "../../map/SeaGeometry";
import type {Player} from "../player/Player";
import type {Boat} from "../boat/Boat";
import {buildings, weapons, rules as r, tradeGold, type Action, type Kind, type Weapon} from "./Balance";

export interface World {
	wrapSea?: boolean;
	mountain?:(tile:number)=>boolean;
	surrender?:(owner:number,winner:number,cells:number[])=>void;
	width: number;
	owners: Uint16Array;
	players: Player[];
	water: (tile: number) => boolean;
	route: (from: number, to: number) => number[];
	boats: () => Boat[];
	sink: (boat: Boat) => void;
	clear: (owner: number, tiles: number[]) => void;
	damage: (owner: number, ratio: number) => void;
	bot: (owner: number) => boolean;
	border: (owner: number) => Set<number>;
}
export type Site = {tile: number; owner: number; kind: Kind; builder?: number; level: number; finish: number; slots: number[]; dock: number};
type Route = {from: Site; to: Site; path: number[]};
type Delivery = Route & {owner: number; recipient: number; index: number; loot: boolean; bounty: number};
type Ship = {id: number; owner: number; tile: number; center: number; hp: number; next: number; path: number[]; index: number};
export type Missile = {
	owner: number;
	from: number;
	to: number;
	kind: Weapon;
	start: number;
	end: number;
	group: number;
	head: boolean;
	victim: number;
};
type Interceptor = {from: number; to: number; start: number; end: number; targets: Missile[]; success: boolean};
const neutral = 65535;
const station = (s: Site) => s.kind === "city" || s.kind === "port" || s.kind === "factory";
const tier = (prices: number[], level: number) => prices[Math.min(level, prices.length - 1)];

// Optional client observers. No browser/audio dependencies in the shared simulation.
export interface MatchFeedback {
	order(owner: number, action: Action, tile: number): void;
	diplomacy(from: number, to: number, command: Command, accepted: boolean): void;
	income(owner: number, train: boolean, tile: number): void;
	advance(owner: number, target?: number): void;
	transport(owner: number, tile: number): void;
	contact(owner: number, tile: number): void;
	shot(owner: number, target: number, tile: number, sunk: boolean): void;
	impact(tile: number, intercepted: boolean, owner: number, victim: number): void;
}

import {award, trackMatch, type newRecord} from "./Medals";
export class Strategy {
	medals?: ReturnType<typeof newRecord>;
	feedback?: MatchFeedback;
	now = 0;
	readonly land:Land;
	readonly anchors=new Map<number,Spine>();
	readonly changed=new Set<number>();
	readonly supply=new Supply(this);
	readonly diplomacy:Diplomacy;
	private exchangeTime=new Map<number,number>();
	exchange(a:number,b:number){
		const key=Math.min(a,b)*1024+Math.max(a,b);
		if(!this.settings.diplomacy||this.diplomacy.blocked(a,b)||(this.exchangeTime.get(key)??0)>this.now)return false;
		let adjacent=false;
		for(const t of this.world.border(a)){
			this.neighbors(t,n=>{if(this.world.owners[n]===b)adjacent=true;});
			if(adjacent)break;
		}
		if(!adjacent||this.diplomacy.score(a,b)<-20)return false;
		this.exchangeTime.set(key,this.now+600);
		for(const id of [a,b])this.world.players[id].gold+=10000*this.settings.economy;
		this.diplomacy.traded(a,b);
		return true;
	}
	sites = new Map<number, Site>();
	siteRevision = 0;
	rails: Route[] = [];
	trains: Delivery[] = [];
	trades: Delivery[] = [];
	fleet: Ship[] = [];
	contacts = new Map<Boat, {gun: Ship; hitAt: number; seen: number}>();
	shots: {from: number; to: number; start: number; sunk: boolean}[] = [];
	losses = new Map<number, {message: string; end: number}>();
	missiles: Missile[] = [];
	interceptors: Interceptor[] = [];
	blasts: {tile: number; radius: number; end: number}[] = [];
	fallout = new Set<number>();
	falloutBlocks = new Map<number, Set<number>>();
	private block(t: number) {
		return this.at(this.x(t) & ~31, this.y(t) & ~31);
	}
	private contaminate(tile: number) {
		this.fallout.add(tile);
		const key = this.block(tile);
		if (!this.falloutBlocks.has(key)) this.falloutBlocks.set(key, new Set());
		this.falloutBlocks.get(key)?.add(tile);
	}
	alerts = new Map<number, {message: string; end: number}>();
	private serial = 0;
	private seed: number;
	private dirty = new Set<Site>();

	private fortZones = new Map<number, Set<Site>>();
	private demolition: number[] = [];
	private ports = new Set<Site>();
	private factories = new Set<Site>();
	private batteries = new Set<Site>();
	private byOwner: Set<Site>[];
	private readonly routeCache = new Map<number, number[]>();
	private readonly patrols: RangeGrid<Ship>;
	private readonly convoys: RangeGrid<Boat>;
	private readonly cargo: RangeGrid<Delivery>;
	private readonly targets: RangeGrid<Missile>;

	private cursor = 0;
	private touched = new Set<number>();
	private tracks = new Map<number,number>();

	private indexTrack(line: Route, delta: number) {
		for (const tile of line.path) {
			const count = (this.tracks.get(tile) ?? 0) + delta;
			if (count) this.tracks.set(tile,count);
			else this.tracks.delete(tile);
		}
	}
	constructor(
		readonly world: World,
		seed: number,
		readonly settings:Match={...defaults,banned:[],nations:[]},
	) {
		this.seed = seed;
		const width = world.width, height = world.owners.length / width, wrap = !!world.wrapSea;
		this.patrols = new RangeGrid(width, height, r.radar, wrap, ship => ship.tile);
		this.convoys = new RangeGrid(width, height, r.radar, wrap, boat => this.at(boat.getX(), boat.getY()));
		this.cargo = new RangeGrid(width, height, r.radar, wrap, trade => this.position(trade));
		// MIRV defense requires the impact site to be within groupRange.
		this.targets = new RangeGrid(width, height, Math.max(r.track, r.groupRange), false,
			m => m.kind === "mirv" ? m.to : this.flight(m));
		this.land=new Land(world.owners,world.width,!!world.wrapSea);
		this.diplomacy=new Diplomacy(this,seed);
		this.byOwner = world.players.map(() => new Set());
	}
	// Persist one structured graph so routes, sites and missiles keep shared identity.
	// Recreate callbacks, spatial indexes and caches from the new match instead.
	snapshot() {
		const {world, land, feedback, onSiteReady, settings, patrols, convoys, cargo, targets, routeCache, docks,
			diplomacy, supply, contacts, attempted, ...state} = this;
		const {game, ...relations} = diplomacy;
		const {g, ...supplyState} = supply;
		const defenses = new Map<Site, Set<number>>();
		for (const site of this.batteries) {
			const ids = attempted.get(site);
			if (ids) defenses.set(site,ids);
		}
		return {state, relations, supplyState, defenses, contacts:Array.from(contacts, ([b,hit]) => ({id:b.id,hit}))};
	}

	restore(data: ReturnType<Strategy["snapshot"]>) {
		Object.assign(this,data.state);
		this.attempted = new WeakMap(data.defenses);
		Object.assign(this.diplomacy,data.relations);
		Object.assign(this.supply,data.supplyState);
		const boats = new Map(this.world.boats().map(b => [b.id,b]));
		for (const {id,hit} of data.contacts) {
			const boat = boats.get(id);
			if (boat) this.contacts.set(boat,hit);
		}
	}

	private roll() {
		this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
		return this.seed / 4294967296;
	}
	get width() {
		return this.world.width;
	}
	x(t: number) {
		return t % this.width;
	}
	y(t: number) {
		return Math.floor(t / this.width);
	}
	seaDistance(a:number,b:number) {
		if (!this.world.wrapSea) return this.dist(a,b);
		return Math.sqrt(seaDelta(this.x(a)-this.x(b),this.width)**2+(this.y(a)-this.y(b))**2);
	}
	dist(a: number, b: number) {
		return Math.sqrt((this.x(a) - this.x(b)) ** 2 + (this.y(a) - this.y(b)) ** 2);
	}
	at(x: number, y: number) {
		return Math.floor(x) + Math.floor(y) * this.width;
	}
	private valid(t: number) {
		return Number.isInteger(t) && t >= 0 && t < this.world.owners.length;
	}
	private neighbors(t: number, visit: (n: number) => void) {
		if (this.x(t) > 0) visit(t - 1);
		if (this.x(t) < this.width - 1) visit(t + 1);
		if (t >= this.width) visit(t - this.width);
		if (t + this.width < this.world.owners.length) visit(t + this.width);
	}
	docks?: Uint8Array;
	dock(tile: number) {
		if (this.docks) return dockAt(tile,this.width,this.docks[tile]);
		let result = -1;
		this.neighbors(tile, (n) => {
			if (this.world.water(n)) result = n;
		});
		if (result<0 && this.world.wrapSea && (this.x(tile)===0 || this.x(tile)===this.width-1)) {
			const across = tile+(this.x(tile)===0 ? 1 : -1)*(this.width-1);
			if(this.world.water(across)) return across;
		}
		return result;
	}
	notice(player: number, message: string, seconds = 4) {
		this.alerts.set(player, {message, end: this.now + seconds * r.tps});
	}
	levels(player: number, kind: Kind, includeWork = false) {
		let n = 0;
		for (const s of this.byOwner[player]) if (s.kind === kind) n += s.level + Number(includeWork && !!s.finish);
		return n;
	}
	price(player: number, action: Action, source = 0) {
		if (action in weapons) return weapons[action as Weapon].price;
		if (action === "ship") {
			let count = 0;
			for (const ship of this.fleet) if (ship.owner === player) count++;
			return tier(r.ships, count);
		}
		const kind = action === "upgrade" ? this.sites.get(source)?.kind : (action as Kind);
		return kind && kind in buildings ? tier(buildings[kind].price, this.levels(player, kind, true)) : 0;
	}
	private available(s: Site) {
		return s.slots.findIndex((t) => t <= this.now);
	}
	check(id: number, action: Action, source: number, target: number, quote?: number) {
		if(this.settings.banned.includes(action)||(!this.settings.nuclear&&(action in weapons||action==="silo")))return tr("Maç ayarlarında kapalı");
		const p = this.world.players[id];
		if (!p?.isAlive() || !p.getTerritorySize() || !this.valid(target) || !Number.isInteger(source) || source < 0)
			return tr("Geçersiz emir");
		const s = this.sites.get(source);
		if (action in buildings) {
			if (this.world.owners[target] !== id) return tr("Kendi toprağınızı seçin");
			if (action === "port" && this.dock(target) < 0) return tr("Denize bitişik kara seçin");
			for (const b of this.sites.values())
				if (this.dist(target, b.tile) < r.spacing) return tr("Yapılar arasında en az 15 karo olmalı");
		} else if (action === "recall") {
			const boat = this.world.boats().find((b) => b.id === source && b.getPlayer().id === id);
			if (!boat || boat.returning || !boat.canReturn()) return tr("Dönüş kıyısı uygun değil");
		} else if (action === "move") {
			const unit = this.fleet.find((f) => f.owner === id && f.id === source);
			if (!unit || !this.world.water(target) || !this.waterPath(unit.tile, target).length)
				return tr("Erişilebilir bir deniz seçin");
		} else {
			if (!s || s.owner !== id || this.world.owners[source] !== id) return tr("Yapı artık sizin değil");
			if (action === "remove") {
				if (this.demolition[id] > this.now) return tr("Yıkım bekleme süresi devam ediyor");
			} else if (action === "upgrade") {
				if (s.finish || s.kind === "fort") return tr("Şu anda yükseltilemez");
			} else if (action === "ship") {
				if (s.kind !== "port" || !s.level || !this.world.water(target) || !this.waterPath(s.dock, target).length)
					return tr("Limandan ulaşılabilen denizi seçin");
			} else if (action in weapons) {
				if(this.diplomacy.allied(id,this.world.owners[target]))return tr("Dost ülke");
				if (s.kind !== "silo" || this.available(s) < 0) return tr("Hazır atış yuvası yok");
				if (this.world.water(target)) return tr("Karada bir hedef seçin");
				if (action === "mirv" && this.world.owners[target] >= neutral - 1) return tr("Bir ülke seçin");
			} else return tr("Geçersiz emir");
		}
		const price = this.price(id, action, source);
		if (quote !== undefined && quote !== price) return tr("Fiyat değişti, tekrar onaylayın");
		return p.gold < price ? tr("Yetersiz altın") : "";
	}
	order(id: number, action: Action, source: number, target: number, quote?: number) {
		const reason = this.check(id, action, source, target, quote);
		if (reason) return reason;
		const p = this.world.players[id];
		p.gold -= this.price(id, action, source);
		if (action in buildings) {
			const kind = action as Kind;
			const site: Site = {
				kind,
				tile: target,
				owner: id,
				finish: this.now + buildings[kind].time,
				level: 0,
				slots: [],
				dock: this.dock(target),
			};
			site.builder = id;
			this.sites.set(target, site);
			this.siteRevision++;
			this.byOwner[id].add(site);
		} else if (action === "recall") {
			const boat = this.world.boats().find(b => b.id === source);
			if (boat) {
				boat.rescue = this.contacts.has(boat);
				boat.recall();
			}
		} else if (action === "move" || action === "ship") {
			let f = this.fleet.find((ship) => ship.id === source);
			if (action === "ship") {
				const tile = this.sites.get(source)?.dock ?? -1;
				f = {owner: id, id: ++this.serial, tile, center: target, hp: r.health, next: this.now, path: [], index: 0};
				this.fleet.push(f);
			}
			if (f) {
				f.center = target;
				f.path = this.waterPath(f.tile, target);
				f.index = 0;
			}
		} else {
			const s = this.sites.get(source);
			if (!s) return tr("Yapı bulunamadı");
			if (action === "remove") {
				this.destroy(s);
				this.demolition[id] = this.now + r.demolition;
			} else if (action === "upgrade") s.finish = this.now + buildings[s.kind].time;
			else this.launch(s, action as Weapon, target);
		}
		this.feedback?.order(id, action, action in buildings ? target : source);
		return "";
	}
	remaining(id: number) {
		return Math.max(0, (this.demolition[id] ?? 0) - this.now);
	}
	private zone(s: Site, add: boolean) {
		const key = Math.floor(this.x(s.tile) / r.fortRadius) + 65536 * Math.floor(this.y(s.tile) / r.fortRadius);
		for (const dx of [-1, 0, 1])
			for (const dy of [-65536, 0, 65536]) {
				const k = key + dx + dy;
				if (!this.fortZones.has(k)) this.fortZones.set(k, new Set());
				const bucket = this.fortZones.get(k);
				if (add) bucket?.add(s);
				else bucket?.delete(s);
			}
	}
	fortified(tile: number) {
		const owner = this.world.owners[tile];
		if (owner >= neutral - 1) return false;
		const bucket = this.fortZones.get(
			Math.floor(this.x(tile) / r.fortRadius) + 65536 * Math.floor(this.y(tile) / r.fortRadius),
		);
		if (bucket) for (const s of bucket) if (s.owner === owner && this.dist(tile, s.tile) <= r.fortRadius) return true;
		return false;
	}
	onSiteReady?: (site: Site) => void;
	private finish(s: Site) {
		s.finish = 0;
		s.level++;
		if (s.kind === "city") this.world.players[s.owner].cityLevels++;
		if (s.kind === "sam" || s.kind === "silo") s.slots.push(0);
		if (s.level === 1) {
			if (s.kind === "fort") this.zone(s, true);
			if (s.kind === "port") this.ports.add(s);
			if (s.kind === "factory") {
				this.factories.add(s);
				if (this.medals?.id === s.owner && s.builder === s.owner) {
					this.medals.factories++;
					award(this.medals, s.owner, "spark");
				}
			}
			if (s.kind === "sam") this.batteries.add(s);
			if (station(s)) this.dirty.add(s);
		}
		this.onSiteReady?.(s);
	}
	private disconnect(s: Site) {
		this.rails = this.rails.filter((line) => {
			if (line.from !== s && line.to !== s) return true;
			this.indexTrack(line,-1);
			return false;
		});
		this.trains = this.trains.filter((l) => l.from !== s && l.to !== s);
		this.trades = this.trades.filter((l) => l.to !== s && (l.loot || l.from !== s));
	}
	private destroy(s: Site) {
		this.disconnect(s);
		this.dirty.delete(s);
		this.ports.delete(s);
		this.factories.delete(s);
		this.batteries.delete(s);
		if (s.kind === "fort" && s.level) this.zone(s, false);
		this.sites.delete(s.tile);
		this.siteRevision++;
		this.byOwner[s.owner].delete(s);
		if (s.kind === "city") this.world.players[s.owner].cityLevels -= s.level;
	}
	change(tile: number, owner: number,old=neutral) {
		if(this.settings.siege)this.supply.changed(tile,old,owner);
		if(owner<65534)this.changed.add(owner);
		if(old<65534)this.changed.add(old);
		if (this.fallout.size && owner < neutral - 1 && this.fallout.delete(tile)) {
			const key = this.block(tile),
				block = this.falloutBlocks.get(key);
			block?.delete(tile);
			if (!block?.size) this.falloutBlocks.delete(key);
		}
		if (this.tracks.size && this.tracks.has(tile)) this.touched.add(tile);
		const s = this.sites.get(tile);
		if (!s || s.owner === owner) return;
		if (owner >= neutral - 1) {
			this.destroy(s);
			return;
		}
		this.disconnect(s);
		this.byOwner[s.owner].delete(s);
		this.byOwner[owner].add(s);
		if (s.kind === "city") {
			this.world.players[s.owner].cityLevels -= s.level;
			this.world.players[owner].cityLevels += s.level;
		}
		s.owner = owner;
		if (s.level && station(s)) this.dirty.add(s);
	}
	tick() {
		this.now++;
		this.diplomacy.tick();
		for (const s of this.sites.values()) if (s.finish === this.now) this.finish(s);
		if (this.now % r.tps === 0) for (const p of this.world.players) if (p.isAlive()) p.gold += r.income*this.settings.economy;
		this.logistics();
		this.naval();
		this.air();
		this.supply.tick();
		if (this.medals) trackMatch(this, this.byOwner[this.medals.id]);
		for (let id = this.now % 200; id < this.world.players.length; id += 200) {
			if (this.world.bot(id)) this.automate(this.world.players[id]);
		}
	}
	private automate(p: Player) {
		if (!p.isAlive() || p.gold < buildings.fort.price[0]) return;
		const id = p.id,
			sites = [...this.byOwner[id]];
		const has = (kind: Kind) => sites.find((s) => s.kind === kind);
		const port = has("port");
		if (port?.level && (this.levels(id,"factory")||this.settings.nations.length&&this.diplomacy.trait[id]===4)&&!this.settings.banned.includes("ship") && !this.fleet.some((f) => f.owner === id) && p.gold >= r.ships[0]) {
			this.order(id, "ship", port.tile, port.dock);
			return;
		}
		const border = this.world.border(id);
		if (!border.size) return;
		const points: number[] = [];
		for (const t of border) {
			points.push(t);
			if (points.length >= 300) break;
		}
		const coast = points.find((t) => this.dock(t) >= 0 && sites.every((s) => this.dist(s.tile, t) >= r.spacing));
		const urgent=this.settings.nations.length&&this.diplomacy.fronts.has(id)&&!has("fort")&&!this.settings.banned.includes("fort");
		let kind: Kind = urgent?"fort":
			!port && !this.settings.banned.includes("port") && coast !== undefined
				? "port"
				: !has("city")
					? "city"
					: !has("factory")
						? "factory"
						: !has("fort")
							? "fort"
							: !has("sam")
								? "sam"
								: "city";
		if(this.settings.banned.includes(kind)){
			const choice=(["city","factory","fort","sam"] as Kind[]).find(k=>!has(k)&&!this.settings.banned.includes(k));
			if(!choice)return;
			kind=choice;
		}
		if (kind === "port" && coast !== undefined) {
			this.order(id, kind, 0, coast);
			return;
		}
		if (p.gold < this.price(id, kind)) return;
		const offset = Math.floor(this.roll() * points.length);
		for (let i = 0; i < Math.min(12, points.length); i++) {
			const t = points[(i + offset) % points.length];
			if (!this.order(id, kind, 0, t)) return;
		}
		const b = has(kind);
		if (b) this.order(id, "upgrade", b.tile, b.tile);
	}
	// Cached routes are immutable and contain one entry per step, even if
	// the hierarchical boat path only gave us a few long segments.
	waterPath(a: number, b: number) {
		if (a === b) return [a];
		const key = a * this.world.owners.length + b;
		const cached = this.routeCache.get(key);
		if (cached) return cached;
		// Expire one route at a time to avoid a burst of cold searches.
		if (this.routeCache.size >= 640) {
			const oldest = this.routeCache.keys().next();
			if (!oldest.done) this.routeCache.delete(oldest.value);
		}
		const path = this.world.route(a, b);
		this.routeCache.set(key, path);
		return path;
	}
	private railPath(a: Site, b: Site) {
		const queue = [a.tile],
			parents = new Map([[a.tile, -1]]);
		let head = 0;
		for (let depth = 1; depth < r.railLimit && head < queue.length; depth++) {
			const tail = queue.length;
			while (head < tail) {
				const tile = queue[head++];
				this.neighbors(tile, (n) => {
					if (this.world.owners[n] !== a.owner || parents.has(n)) return;
					if (Math.abs(this.x(n) - this.x(b.tile)) + Math.abs(this.y(n) - this.y(b.tile)) + depth >= r.railLimit)
						return;
					parents.set(n, tile);
					queue.push(n);
				});
				if (parents.has(b.tile)) {
					const path: number[] = [];
					for (let t = b.tile; t !== -1; t = parents.get(t) ?? -1) path.push(t);
					return path.reverse();
				}
			}
		}
		return [];
	}
	private connect(s: Site) {
		for (const b of this.byOwner[s.owner]) {
			if (!b.level || !station(b) || s === b || (s.kind !== "factory" && b.kind !== "factory")) continue;
			const d = this.dist(s.tile, b.tile);
			if (d <= r.spacing || d > r.railRange) continue;
			const [from, to] = s.kind === "factory" ? [s, b] : [b, s];
			if (this.rails.some((l) => (l.from === from && l.to === to) || (l.from === to && l.to === from))) continue;
			const path = this.railPath(from, to);
			if (path.length) {
				const line = {from,to,path};
				this.rails.push(line);
				this.indexTrack(line,1);
			}
		}
	}
	private send(s: Site, to: Site, path: number[]): Delivery {
		return {owner: s.owner, recipient: to.owner, from: s, to, path, index: 0, loot: false, bounty: 0};
	}
	private trade(s: Site) {
		if (this.settings.banned.includes("trade")||this.ports.size < 2) return;
		const traffic = this.trades.length / (r.traffic * this.ports.size);
		if (this.roll() >= (1 - (1 - r.tradeChance) ** s.level) / (1 + traffic * traffic)) return;
		const choices: {to: Site; weight: number}[] = [];
		let sum = 0;
		for (const to of this.ports)
			if (to.owner !== s.owner && !this.diplomacy.blocked(s.owner,to.owner)) {
				const weight = to.level / (25 + this.seaDistance(s.tile, to.tile));
				sum += weight;
				choices.push({to, weight});
			}
		// Weighted sampling without replacement, retry disconnected seas.
		for (let attempt = 0; attempt < 4 && choices.length; attempt++) {
			let pick = this.roll() * sum;
			let i = 0;
			while (i < choices.length - 1 && (pick -= choices[i].weight) > 0) i++;
			const {to, weight} = choices.splice(i, 1)[0];
			sum -= weight;
			const path = this.waterPath(s.dock, to.dock);
			if (path.length) {
				this.trades.push(this.send(s, to, path));
				break;
			}
		}
	}
	sailing(unit: Ship | Delivery) {
		const last = unit.path.length - 1;
		const i = Math.max(0,Math.min(last-1,Math.floor(unit.index)));
		const a = unit.path[i], b = unit.path[i+1] ?? a;
		const dx = this.world.wrapSea ? seaDelta(this.x(b)-this.x(a),this.width) : this.x(b)-this.x(a), dy = this.y(b)-this.y(a);
		const t = Math.min(1,unit.index-i);
		return {x:this.x(a)+.5+dx*t, y:this.y(a)+.5+dy*t, dx, dy};
	}
	position(unit: {index: number; path: number[]; from?: Site}, offset = 0) {
		const i = Math.min(unit.path.length - 1, Math.floor(unit.index + offset));
		return unit.from?.kind === "factory" && unit.from.tile !== unit.path[0]
			? unit.path[unit.path.length - 1 - i]
			: unit.path[i];
	}
	private advanceAll(items: Delivery[], train: boolean) {
		let live = 0;
		for (let i = 0; i < items.length; i++) if (this.advance(items[i], train)) items[live++] = items[i];
		items.length = live;
	}
	private advance(d: Delivery, train: boolean) {
		if(!train&&!d.loot&&this.diplomacy.blocked(d.owner,d.recipient))return false;
		if (d.to.owner !== d.recipient || (!d.loot && d.from.owner !== d.owner) || !this.world.players[d.owner].isAlive())
			return false;
		d.index += train ? r.trainSpeed : r.tradeSpeed;
		if (d.index < d.path.length - 1) return true;
		const amount = train
			? r.trainGold * (d.to.kind === "factory" ? 1 : d.to.level + 1)
			: d.loot
				? d.bounty
				: tradeGold(d.path.length - 1, this.levels(d.owner, "port"));
		this.world.players[d.owner].gold += Math.round(amount*this.settings.economy);
		if (!train && !d.loot && d.owner !== d.recipient) award(this.medals, d.owner, "voyage");
		if (!train && !d.loot) this.diplomacy.traded(d.owner,d.recipient);
		if (!train && !d.loot) this.world.players[d.recipient].gold += Math.round(amount*this.settings.economy);
		this.feedback?.income(d.owner, train, d.to.tile);
		this.notice(d.owner, (train ? tr("Tren") : d.loot ? tr("Ganimet") : tr("Ticaret")) + " +" + String(Math.round(amount*this.settings.economy)));
		return false;
	}
	private logistics() {
		if (this.touched.size) {
			const broken = new Set<number[]>();
			this.rails = this.rails.filter((l) => {
				if (!l.path.some((t) => this.touched.has(t) && this.world.owners[t] !== l.from.owner)) return true;
				this.indexTrack(l,-1);
				broken.add(l.path);
				this.dirty.add(l.from);
				return false;
			});
			if (broken.size) this.trains = this.trains.filter((t) => !broken.has(t.path));
			this.touched.clear();
		}
		// Retry disconnected networks gradually as territory grows.
		if (this.factories.size && this.now % 10 === 0) {
			const factory = [...this.factories][this.cursor++ % this.factories.size];
			this.dirty.add(factory);
		}
		for (const s of this.dirty) {
			this.connect(s);
			this.dirty.delete(s);
			break;
		}
		for (const s of this.factories) {
			if (this.settings.banned.includes("train")||(this.now + s.tile) % Math.max(r.tps, Math.floor(r.trainPeriod / s.level))) continue;
			const lines = this.rails.filter((l) => l.from === s || l.to === s);
			if (!lines.length) continue;
			const l = lines[Math.floor(this.roll() * lines.length)];
			this.trains.push(l.from === s ? this.send(s, l.to, l.path) : this.send(s, l.from, l.path));
		}
		for (const s of this.ports) if ((this.now + s.tile) % r.tps === 0) this.trade(s);
		if(this.settings.banned.includes("train"))this.trains.length=0;
		this.advanceAll(this.trains, true);
	}
	// Air defense, missile flight and impact
	private launch(s: Site, kind: Weapon, target: number) {
		s.slots[this.available(s)] = this.now + r.reload;
		const end = this.now + Math.max(40, Math.ceil(this.dist(s.tile, target) / r.flightSpeed));
		const owner = this.world.owners[target];
		if(owner!==s.owner)this.diplomacy.hostile(s.owner,owner);
		this.missiles.push({
			from: s.tile,
			to: target,
			owner: s.owner,
			start: this.now,
			end,
			group: ++this.serial,
			kind,
			head: false,
			victim: owner,
		});
		if (owner < neutral - 1) this.warn(owner, kind, end, target);
	}
	warnings = new Map<number, {message: string; end: number; tile: number}>();
	private warn(id: number, kind: Weapon, end: number, tile: number) {
		this.warnings.set(id, {message: tr("Gelen füze · ") + weapons[kind].name, end, tile});
	}
	flight(m: {from: number; to: number; start: number; end: number}, time = this.now) {
		const u = Math.max(0, Math.min(1, (time - m.start) / (m.end - m.start)));
		return this.at(this.x(m.from) * (1 - u) + this.x(m.to) * u + 0.5, this.y(m.from) * (1 - u) + this.y(m.to) * u + 0.5);
	}
	// Only scan on separation. A spatial hash bounds separation checks to
	// nine buckets and the traversal visits every candidate at most once.
	centers(target: number, id = this.world.owners[target]) {
		const points: number[] = [];
		if (id >= neutral - 1) return points;
		const buckets = new Map<number, number[]>();
		const add = (t: number) => {
			const x = this.x(t),
				y = this.y(t);
			if (this.dist(t, target) > r.spread) return;
			const key = Math.floor(x / r.separation) + 65536 * Math.floor(y / r.separation);
			for (let dy = -1; dy <= 1; dy++)
				for (let dx = -1; dx <= 1; dx++) {
					const others = buckets.get(key + dx + 65536 * dy);
					if (others)
						for (const p of others) if (Math.abs(this.x(p) - x) + Math.abs(this.y(p) - y) < r.separation) return;
				}
			if (!buckets.has(key)) buckets.set(key, []);
			buckets.get(key)?.push(t);
			points.push(t);
		};
		if (this.world.owners[target] === id) add(target);
		const n = this.world.owners.length;
		let step = 7919;
		while (n % step === 0) step--;
		// For arbitrary map dimensions choose a coprime stride.
		for (; ; step--) {
			let a = n,
				b = step;
			while (b) {
				const m = a % b;
				a = b;
				b = m;
			}
			if (a === 1) break;
		}
		for (let i = 0, t = target; i < n && points.length < r.heads; i++, t = (t + step) % n)
			if (this.world.owners[t] === id) add(t);
		return points;
	}
	private split(m: Missile) {
		const id = m.victim;
		const points = this.centers(m.to, id);
		if (points.length) this.warn(id, m.kind, this.now + r.splitTicks, m.to);
		for (const t of points)
			this.missiles.push({...m, from: m.to, to: t, head: true, start: this.now, end: this.now + r.splitTicks});
	}
	private defend() {
		this.targets.reset();
		for (const s of this.batteries) {
			if (this.available(s) < 0) continue;
			let groups: Map<number, Missile[]> | undefined;
			const candidates = this.batteries.size < 4 ? this.missiles : this.targets.near(this.missiles, s.tile);
			for (const m of candidates) {
				if (m.owner === s.owner || m.end <= this.now) continue;
				if (this.available(s) < 0) break;
				const tile = this.flight(m),
					d = this.dist(tile, s.tile);
				if (m.kind === "mirv") {
					if (!m.head || d > r.groupTrack || this.dist(s.tile, m.to) > r.groupRange) continue;
					groups ??= new Map();
					if (!groups.has(m.group)) groups.set(m.group, []);
					groups.get(m.group)?.push(m);
					continue;
				}
				if (d > r.track) continue;
				if (this.world.owners[m.to] === s.owner) this.warn(s.owner, m.kind, m.end, m.to);
				if (d <= r.intercept) this.intercept(s, [m]);
			}
			if (groups) for (const group of groups.values()) if (this.available(s) >= 0) this.intercept(s, group);
		}
	}
	private attempted = new WeakMap<Site, Set<number>>();
	private intercept(s: Site, targets: Missile[]) {
		const m = targets[0];
		const tried = this.attempted.get(s) ?? new Set<number>();
		if (tried.has(m.group)) return;
		for (let dt = 1; dt < m.end - this.now; dt++) {
			const tile = this.flight(m, this.now + dt);
			if (this.dist(tile, s.tile) > dt * r.interceptorSpeed) continue;
			tried.add(m.group);
			this.attempted.set(s, tried);
			s.slots[this.available(s)] = this.now + r.reload;
			this.interceptors.push({
				from: s.tile,
				to: tile,
				start: this.now,
				end: this.now + dt,
				targets,
				success: this.roll() < weapons[m.kind].chance,
			});
			return;
		}
	}
	private air() {
		if (this.blasts.length) this.blasts = this.blasts.filter((b) => b.end > this.now);
		if (!this.missiles.length && !this.interceptors.length) return;
		this.interceptors = this.interceptors.filter((i) => {
			if (i.end > this.now) return true;
			if (i.success) {
				const hit = new Set(i.targets);
				this.missiles = this.missiles.filter((m) => !hit.has(m));
				this.feedback?.impact(i.to, true, i.targets[0]?.owner, i.targets[0]?.victim);
				this.blasts.push({tile: i.to, radius: 4, end: this.now + 12});
			}
			return false;
		});
		const impacts = this.missiles.filter((m) => m.end <= this.now);
		if (impacts.length) {
			this.missiles = this.missiles.filter((m) => m.end > this.now);
			for (const m of impacts) if (m.kind === "mirv" && !m.head) this.split(m);
			this.blast(impacts.filter((m) => m.kind !== "mirv" || m.head));
		}
		if (this.missiles.length) this.defend();
		for (const [id, warning] of this.warnings) {
			if (warning.end <= this.now || !this.missiles.some((m) => m.victim === id || this.world.owners[m.to] === id))
				this.warnings.delete(id);
		}
	}
	private blast(hits: Missile[]) {
		if (!hits.length) return;
		const damage = new Map<number, number[]>(),
			removed = new Set<number>();
		for (const m of hits) {
			const {inner, outer} = weapons[m.kind];
			this.feedback?.impact(m.to, false, m.owner, m.victim);
			this.blasts.push({tile: m.to, radius: outer, end: this.now + r.tps * 2});
			const x = this.x(m.to),
				y = this.y(m.to);
			for (let dy = -outer; dy <= outer; dy++)
				for (let dx = -outer; dx <= outer; dx++) {
					const d = dx * dx + dy * dy;
					if (d > outer * outer || x + dx < 0 || x + dx >= this.width) continue;
					const t = this.at(x + dx, y + dy);
					if (!this.valid(t)||this.diplomacy.allied(m.owner,this.world.owners[t])) continue;
					const site = this.sites.get(t);
					if (site) this.destroy(site);
					if (this.world.water(t) || removed.has(t) || (d > inner * inner && this.roll() >= 0.5)) continue;
					this.contaminate(t);
					removed.add(t);
					const id = this.world.owners[t];
					if (id >= neutral - 1) continue;
					if (!damage.has(id)) damage.set(id, []);
					damage.get(id)?.push(t);
				}
		}
		const safe = (t: number,id:number) => !hits.some((m) => !this.diplomacy.allied(id,m.owner)&&this.dist(t, m.to) <= weapons[m.kind].outer);
		this.fleet = this.fleet.filter((f) => safe(f.tile,f.owner));
		this.trains = this.trains.filter((t) => safe(this.position(t),t.owner));
		this.trades = this.trades.filter((t) => safe(this.position(t),t.owner));
		for (const b of [...this.world.boats()]) if (!safe(this.at(b.getX(), b.getY()),b.getPlayer().id)) this.world.sink(b);
		for (const [owner, tiles] of damage) {
			const p = this.world.players[owner],
				ratio = Math.min(1, tiles.length / Math.max(1, p.getTerritorySize()));
			p.removeTroops(Math.ceil(p.getTroops() * ratio));
			this.world.damage(owner, ratio);
			this.world.clear(owner, tiles);
			this.notice(owner, tr("Serpinti · −{0} karo", tiles.length));
		}
	}
	// Naval patrols and prizes
	private raid(f: Ship, d: Delivery) {
		const tile = this.position(d);
		const homes = [...this.ports]
			.filter((s) => s.owner === f.owner)
			.sort((a, b) => this.seaDistance(tile, a.dock) - this.seaDistance(tile, b.dock));
		for (const port of homes) {
			const path = this.waterPath(tile, port.dock);
			if (!path.length) continue;
			if (!d.loot) d.bounty = tradeGold(Math.floor(d.index), this.levels(d.owner, "port"));
			this.notice(d.owner, tr("Ticaret gemisi ele geçirildi"));
			d.path = path;
			d.to = port;
			d.index = 0;
			d.owner = f.owner;
			d.recipient = f.owner;
			d.loot = true;
			this.cargo.reset();
			this.notice(f.owner, tr("Ganimet limana dönüyor"));
			return true;
		}
		return false;
	}
	private engage(f: Ship) {
		const enemy = (owner: number, tile: number) => owner !== f.owner && this.seaDistance(f.tile, tile) <= r.radar && !this.diplomacy.allied(f.owner,owner);
		let fired = false;
		let sunk: Boat | undefined;
		// A convoy gets one warning window and one damage interval across all guns.
		const boats = this.world.boats();
		for (const b of this.fleet.length < 16 ? boats : this.convoys.near(boats, f.tile)) {
			const t = this.at(b.getX(), b.getY());
			const owner = b.getPlayer().id;
			if (!enemy(owner, t)) continue;
			let contact = this.contacts.get(b);
			if (!contact) {
				contact = {gun: f, hitAt: this.now + r.lockTicks, seen: this.now};
				this.contacts.set(b, contact);
				this.feedback?.contact(owner, t);
			}
			contact.seen = this.now;
			if (contact.gun.hp <= 0
				|| this.seaDistance(contact.gun.tile,t) > r.radar) contact.gun = f;
			if (fired || this.now < contact.hitAt || f.next > this.now) continue;
			contact.gun = f;
			contact.hitAt = this.now + r.reloadGun;
			this.diplomacy.hostile(f.owner,owner);
			b.hp -= r.transportDamage;
			this.feedback?.shot(f.owner, owner, t, b.hp <= 0);
			this.shots.push({from:f.tile, to:t, start:this.now, sunk:b.hp <= 0});
			if (b.hp <= 0) {
				this.losses.set(owner, {message: tr("{0} nakliye #{1} gemisini batırdı · {2} asker kaybedildi", this.world.players[f.owner].name, b.id, b.troops), end:this.now + 8*r.tps});
				this.contacts.delete(b);
				sunk = b;
			}
			fired = true;
		}
		if (sunk) {
			this.world.sink(sunk);
			this.convoys.reset();
		}
		if (fired) return true;
		if (f.next > this.now) return false;
		for (const target of this.patrols.near(this.fleet, f.tile))
			if (target.hp > 0 && enemy(target.owner, target.tile)) {
				this.diplomacy.hostile(f.owner,target.owner);
				target.hp -= r.minDamage + Math.floor(this.roll() * (r.maxDamage - r.minDamage + 1));
				this.feedback?.shot(f.owner, target.owner, target.tile, target.hp <= 0);
				this.shots.push({from:f.tile, to:target.tile, start:this.now, sunk:target.hp <= 0});
				if (target.hp <= 0) this.losses.set(target.owner, {message:this.world.players[f.owner].name + tr(" savaş geminizi batırdı"), end:this.now + 8*r.tps});
				return true;
			}
		if (this.levels(f.owner, "port"))
			for (const trade of this.fleet.length < 16 ? this.trades : this.cargo.near(this.trades, f.tile)) {
				if (trade.recipient !== f.owner && !this.diplomacy.allied(f.owner,trade.recipient) && enemy(trade.owner, this.position(trade)) && this.raid(f, trade)) return true;
			}
		return false;
	}
	private naval() {
		this.patrols.reset();
		this.convoys.reset();
		this.cargo.reset();
		for (let i = 0; i < this.fleet.length; i++) {
			const f = this.fleet[i];
			if (f.hp <= 0 || !this.world.players[f.owner].isAlive()) {
				f.hp = 0;
				continue;
			}
			if (this.now % r.tps === 0 && this.levels(f.owner, "port")) f.hp = Math.min(r.health, f.hp + r.healing);
			if (f.index < f.path.length - 1) {
				f.index += r.shipSpeed;
				const tile = this.position(f);
				this.patrols.move(i, f.tile, tile);
				f.tile = tile;
			} else if ((this.now + f.id) % r.tps === 0) {
				const angle = this.roll() * Math.PI * 2;
				const radius = r.patrol * Math.sqrt(this.roll());
				const x = this.x(f.center) + Math.round(Math.cos(angle) * radius),
					y = this.y(f.center) + Math.round(Math.sin(angle) * radius);
				const goal = this.at(this.world.wrapSea ? seaX(x,this.width) : x, y);
				if (
					(this.world.wrapSea || (x >= 0 && x < this.width)) &&
					this.valid(goal) &&
					this.world.water(goal) &&
					this.seaDistance(goal, f.center) <= r.patrol
				) {
					const path = this.waterPath(f.tile, goal);
					if (path.length && path.every((t) => this.seaDistance(t, f.center) <= r.patrol)) {
						f.path = path;
						f.index = 0;
					}
				}
			}
			if ((this.now + f.id) % 4 === 0 && this.engage(f)) f.next = this.now + r.reloadGun;
		}
		if (this.contacts.size) {
			const boats = this.world.boats();
			const active = this.contacts.size > 32 && boats.length > 64 ? new Set(boats) : undefined;
			for (const [b,c] of this.contacts)
				if (this.now - c.seen >= 4 || !(active ? active.has(b) : boats.includes(b))) this.contacts.delete(b);
		}
		while (this.shots.length && this.now - this.shots[0].start > r.tps) this.shots.shift();
		let live = 0;
		for (const f of this.fleet) if (f.hp > 0) this.fleet[live++] = f;
		this.fleet.length = live;
		this.advanceAll(this.trades, false);
	}
}
export let strategy: Strategy | undefined;
export function setStrategy(value?: Strategy) {
	strategy = value;
}
