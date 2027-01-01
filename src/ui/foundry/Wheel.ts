import {wheelPosition, wheelLayout} from "../element/OrderWheel";
import {byId} from "./Interface";
import {icon} from "./Icons";

type Point = {x: number; y: number};

// Measure only on opening. Reserve real control rectangles, including safe
// area insets, rather than assuming a particular orientation or status bar.
export function layoutRing(wheel: HTMLElement, point: Point, buttons: HTMLButtonElement[]) {
	const top = byId("statusBar").getBoundingClientRect().bottom + 6;
	const bottom = byId("command").getBoundingClientRect().top - 6;
	const left = byId("statusBar").getBoundingClientRect().left;
	const right = byId("statusBar").getBoundingClientRect().right;
	const blocks = ["mapTools", "worldNews", "offer", "zoomTools"]
		.map((id) => byId(id).getBoundingClientRect())
		.filter((rect) => rect.width > 0);
	const {x, y} = point;
	const {left: l, top: t, size} = wheelLayout(x, y, innerWidth, innerHeight, {top, bottom, left, right, blocks});

	Object.assign(wheel.style, {left: String(l) + "px", top: String(t) + "px"});
	wheel.style.setProperty("--d", String(size) + "px");
	wheel.style.setProperty("--sz", String(Math.min(82, size * 0.292)) + "px");
	wheel.classList.toggle("compact", size < 254);
	const ring = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	ring.setAttribute("class", "ring");
	ring.setAttribute("viewBox", "0 0 300 300");
	ring.setAttribute("aria-hidden", "true");
	const step = (2 * Math.PI) / buttons.length;
	const polar = (angle: number, r: number) => [150 + r * Math.sin(angle), 150 - r * Math.cos(angle)].join(" ");
	buttons.forEach((button, i) => {
		const pos = wheelPosition(i, buttons.length);
		button.classList.add("slot");
		button.style.left = String(pos.x) + "%";
		button.style.top = String(pos.y) + "%";
		const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
		const a = (i - 0.5) * step + 0.009,
			b = (i + 0.5) * step - 0.009;
		const arc = buttons.length === 1 ? "1" : "0";
		path.setAttribute(
			"d",
			"M" +
				polar(a, 148) +
				"A148 148 0 " +
				arc +
				" 1 " +
				polar(b, 148) +
				"L" +
				polar(b, 52) +
				"A52 52 0 " +
				arc +
				" 0 " +
				polar(a, 52) +
				"Z",
		);
		path.onclick = () => button.click();
		const focus = (on: boolean) => {
			path.classList.toggle("selected", on);
			button.classList.toggle("selected", on);
		};
		for (const element of [button, path]) {
			element.onpointerenter = () => focus(true);
			element.onpointerleave = () => focus(false);
		}
		button.onfocus = () => focus(true);
		button.onblur = () => focus(false);
		ring.append(path);
	});
	wheel.querySelector(".ring")?.remove();
	wheel.prepend(ring);
	const anchor = byId("anchor");
	anchor.style.left = String(x) + "px";
	anchor.style.top = String(y) + "px";
	anchor.hidden = false;
}
export function labelWithIcon(button: HTMLButtonElement, name: string, text: string, cost?: string) {
	button.innerHTML = icon(name);
	button.append(text);
	if (cost) {
		const detail = document.createElement("small");
		detail.textContent = cost;
		button.append(detail);
	}
}
