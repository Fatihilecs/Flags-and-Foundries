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
import type {Medal} from "../../game/strategy/Medals";

// Each die is cut in a 32-unit square, then set in the same brass frame.
const dies: Record<Medal,[string,string]> = {
	dice:["#a03c28","M4 4H28V28H4Z M9 9V12H12V9Z M20 9V12H23V9Z M14 14V18H18V14Z M9 20V23H12V20Z M20 20V23H23V20Z"],
	crown:["#703658","M3 8L10 14L16 4L22 14L29 8L26 23H6Z M6 25H26V28H6Z M16 13L13 17L16 21L19 17Z"],
	phoenix:["#9d321e","M16 30L11 21L3 15L10 16L2 6L13 12L15 19L16 8L21 4L25 8H20L19 14L30 6L22 16L29 15L21 21Z M6 22L12 25L9 29Z M26 22L20 25L23 29Z"],
	spark:["#a94420","M17 1L8 17L14 18L11 31L25 12L18 13L22 1Z M3 6L9 10L6 12Z M25 22L30 25L23 25Z M2 23L7 19L8 22Z"],
	foundry:["#18605e","M3 29V3H6V29Z M8 4H27L23 9L27 14H8Z M9 29V22L15 18V22L21 18V22L28 18V29Z M12 24V27H15V24Z M21 24V27H24V24Z"],
	chimney:["#6a4651","M4 28V19L12 15V19L19 15L20 9H25L27 28Z M20 13H25V15H20Z M7 22V25H11V22Z M14 22V25H18V22Z M22 7C18 3 10 10 6 2C13 5 21 -1 24 6Z"],
	pact:["#245370","M5 3H23V9L12 20L11 25L16 24L23 17V29H5Z M8 8H18V10H8Z M8 13H14V15H8Z M14 22L15 19L26 7L29 10L17 22Z"],
	deadline:["#8a5421","M5 3H27V6H5Z M5 26H27V29H5Z M8 8H24V11L18 16L24 21V24H8V21L14 16L8 11Z M11 10L16 14L21 10Z M12 22H20L16 18Z"],
	wolf:["#344c69","M3 3L12 9L16 7L20 9L29 3L27 15L30 21L23 20L16 30L9 20L2 21L5 15Z M7 13L13 15V18L9 17Z M25 13L19 15V18L23 17Z M13 22L16 26L19 22Z"],
	voyage:["#1a596c","M15 2V19H4Z M17 5L28 19H17Z M2 21H30L25 26H7Z M4 28H28V30H4Z"],
	rescue:["#913529","M16 2A14 14 0 1 0 16 30A14 14 0 1 0 16 2 M16 10A6 6 0 1 0 16 22A6 6 0 1 0 16 10 M6 9L9 6L13 10L10 13Z M23 6L26 9L22 13L19 10Z M6 23L9 26L13 22L10 19Z M23 26L26 23L22 19L19 22Z"],
	corridor:["#25634a","M2 8H6V13H26V8H30V26H25C25 13 7 13 7 26H2Z M9 7H21L18 4H22L27 9L22 12H18L21 10H9Z M9 28Q12 25 16 27T23 27V30H9Z"],
};
export function emblem(id: Medal) {
	const [enamel,path] = dies[id];
	return `<svg viewBox="0 0 64 72" class="emblem" aria-hidden="true">
	<path fill="#852f24" d="M13 44H51L55 71L42 65L35 71L32 55L29 71L22 65L9 71Z"/>
	<path fill="#edb56a" d="M17 53L14 67L17 66L20 53ZM47 53L50 67L47 66L44 53Z"/>
	<path fill="#83502d" d="M32 1L54 10L63 32L54 54L32 64L10 54L1 32L10 10Z"/>
	<path fill="#efbe6b" d="M32 1L54 10L63 31L54 52L32 61L10 52L1 31L10 10Z"/>
	<path fill="#ffe6a1" d="M32 1L54 10L32 31L10 10L1 31L10 10Z"/>
	<circle cx="32" cy="31" r="26" fill="${enamel}" stroke="#633e24" stroke-width="2"/>
	<circle cx="32" cy="31" r="23" fill="none" stroke="#ffda89" stroke-dasharray="1 3" stroke-width="1.6"/>
	<path fill="#fff0bc" fill-rule="evenodd" transform="translate(16 15)" d="${path}"/></svg>`;
}
