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
import {tr, locale, language} from "../../i18n/Locale";
const numbers = new Intl.NumberFormat(locale, {maximumFractionDigits: 0});
const compact = new Intl.NumberFormat(locale, {maximumFractionDigits: 1});
const tiny = new Intl.NumberFormat(locale, {maximumFractionDigits: 3});
export const count = (n: number) => numbers.format(Math.floor(n));
export function shortCount(n: number) {
	if (n >= 1e9) return compact.format(n / 1e9) + tr(" Mr");
	if (n >= 1e6) return compact.format(n / 1e6) + tr(" Mn");
	if (n >= 1e4) return compact.format(n / 1e3) + tr(" B");
	return count(n);
}

export function percent(part: number) {
	const n = (part > 0 && part < 0.001 ? tiny : compact).format(100 * part);
	return language === "tr" ? "%"+n : n+"%";
}

// Match the 10-bit power field and the rounding used by both land and sea.
export function attackPower(position: number) {
	return Math.round(((4 ** (Math.min(1000, Math.max(0, position)) / 1000) - 1) * 1000) / 3);
}

export function elapsedTime(ms: number) {
	return (
		Math.floor(ms / 60000)
			.toString()
			.padStart(2, "0") +
		":" +
		(Math.floor(ms / 1000) % 60).toString().padStart(2, "0")
	);
}
