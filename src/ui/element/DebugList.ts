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
