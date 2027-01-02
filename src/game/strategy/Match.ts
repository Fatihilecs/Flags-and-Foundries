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
export type Nation = {code: string; name: string; runs: number[]};
export const defaults = {
	bots: 499,
	difficulty: 1,
	gold: 0,
	troops: 1000,
	economy: 1,
	speed: 1,
	diplomacy: true,
	siege: false,
	nuclear: true,
	banned: [] as string[],
	teams: 0,
	victory: 90,
	nations: [] as Nation[],
};
export type Match = typeof defaults & {randomCountry?: boolean};
export function validateMatch(m: Match, humans = 1) {
	const count = m.nations.length || m.bots + humans;
	if (!Number.isInteger(count) || count < 2 || m.bots < 0 || m.bots > 499 || m.nations.length > 500)
		return tr("2–500 ülke gerekli");
	if (!Number.isInteger(m.teams) || m.teams === 1 || m.teams < 0 || m.teams > count)
		return tr("Takım sayısı ülke sayısını aşamaz");
	if (
		![0.5, 1, 1.5, 2].includes(m.speed) ||
		![0.5, 1, 2, 4].includes(m.economy) ||
		![0, 1, 2].includes(m.difficulty)
	)
		return tr("Geçersiz hız veya zorluk");
	if (
		!Number.isInteger(m.gold) ||
		m.gold < 0 ||
		m.gold > 10000000 ||
		!Number.isInteger(m.troops) ||
		m.troops < 1 ||
		m.troops > 2100
	)
		return tr("Altın 0–10 milyon, asker 1–2100 olmalı");
	if (!Number.isInteger(m.victory) || m.victory < 51 || m.victory > 100) return tr("Zafer eşiği %51–100 olmalı");
	return "";
}
