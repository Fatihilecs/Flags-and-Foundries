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
import {getDebugEvents} from "../../util/DebugData";
import {button, paragraph, showDialog} from "../foundry/Interface";

export function showDebugEvents() {
	const rows: HTMLElement[] = [];
	for (const event of getDebugEvents()) {
		rows.push(paragraph(event.name + " · " + new Date(event.time).toLocaleTimeString()));
		for (const entry of event.data) {
			const text = JSON.stringify(entry.value) ?? "undefined";
			const item = button(entry.name + " · " + text, () => {
				void copy();
			});
			async function copy() {
				try {
					await navigator.clipboard.writeText(text);
					item.textContent = tr("Kopyalandı");
					setTimeout(() => (item.textContent = entry.name + " · " + text), 1200);
				} catch {
					window.getSelection()?.selectAllChildren(item);
				}
			}
			item.title = tr("Kopyala");
			rows.push(item);
		}
	}
	if (!rows.length) rows.push(paragraph(tr("Kaydedilmiş hata ayıklama olayı yok.")));
	showDialog(tr("Hata ayıklama olayları"), rows);
}
