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
