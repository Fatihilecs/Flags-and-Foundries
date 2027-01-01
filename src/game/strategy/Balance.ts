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
export const prices = [125000, 250000, 500000, 1000000];
export const rules = {
	tps: 20,
	income: 1000,
	landCapacity: 100,
	cityCapacity: 25000,
	spacing: 15,
	demolition: 100,
	reload: 150,
	fortRadius: 30,
	loss: 5,
	delay: 3,
	fallout: 3,
	railRange: 80,
	railLimit: 100,
	trainGold: 25000,
	trainPeriod: 240,
	trainSpeed: 1,
	tradeChance: 0.2,
	traffic: 4,
	tradeBase: 50000,
	tradeStep: 100,
	portBonus: 0.25,
	decay: 0.9,
	tradeSpeed: 0.55,
	transports: 3,
	transportHealth: 600,
	transportDamage: 200,
	lockTicks: 80,
	patrol: 100,
	radar: 130,
	health: 1000,
	reloadGun: 40,
	minDamage: 200,
	maxDamage: 300,
	healing: 10,
	shipSpeed: 0.65,
	ships: [250000, 500000, 750000, 1000000],
	track: 140,
	intercept: 70,
	groupTrack: 400,
	groupRange: 50,
	groupChance: 0.5,
	interceptorSpeed: 5,
	flightSpeed: 2,
	splitTicks: 100,
	spread: 1500,
	separation: 55,
	heads: 350,
};
export const buildings = {
	city: {name: tr("Şehir"), price: prices, time: 40, info: tr("+25.000 asker kapasitesi")},
	port: {name: tr("Liman"), price: prices, time: 40, info: tr("Kıyıda ticaret ve filo")},
	factory: {name: tr("Fabrika"), price: prices, time: 40, info: tr("80 karo içinde demiryolu")},
	fort: {name: tr("Karakol"), price: [50000, 100000, 150000, 200000, 250000], time: 100, info: tr("30 karoda savunma")},
	silo: {name: tr("Füze silosu"), price: [1000000], time: 200, info: tr("Her seviyede bir atış")},
	sam: {name: "SAM", price: [1500000, 3000000], time: 600, info: tr("Otomatik hava savunması")},
};
export const weapons = {
	atom: {name: tr("Atom"), price: 750000, inner: 12, outer: 30, chance: 1},
	hydrogen: {name: tr("Hidrojen"), price: 5000000, inner: 80, outer: 100, chance: 0.8},
	mirv: {name: "MIRV", price: 35000000, inner: 12, outer: 18, chance: rules.groupChance},
};
export type Kind = keyof typeof buildings;
export type Weapon = keyof typeof weapons;
export const actions = [
	"city",
	"port",
	"factory",
	"fort",
	"silo",
	"sam",
	"upgrade",
	"remove",
	"ship",
	"move",
	"recall",
	"atom",
	"hydrogen",
	"mirv",
] as const;
export type Action = (typeof actions)[number];
export function tradeGold(steps: number, levels: number) {
	const bonus = (rules.portBonus * (1 - rules.decay ** levels)) / (1 - rules.decay);
	return Math.round((rules.tradeBase + steps * rules.tradeStep) * (1 + bonus));
}
export function winner<T extends {getTerritorySize(): number}>(players: T[]) {
	let total = 0,
		best: T | undefined;
	for (const p of players) {
		total += p.getTerritorySize();
		if (!best || p.getTerritorySize() > best.getTerritorySize()) best = p;
	}
	return best && best.getTerritorySize() * 10 > total * 9 ? best : null;
}
