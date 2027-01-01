import {canvasContext} from "../../renderer/Canvas2D";
import type {Nation} from "../../game/strategy/Match";
import {Land} from "../../game/strategy/Land";

// A small print made from the same ownership runs and terrain as the match.
// Use a cell of the largest component, including islands and the date line.
export class MapPreview {
	private readonly land: Land;
	private readonly owners: Uint16Array;
	private readonly base = new Image();
	private readonly ctx: CanvasRenderingContext2D;
	private index = -1;
	private dark = false;
	private readonly width: number;
	private readonly height = 1280;

	constructor(
		private canvas: HTMLCanvasElement,
		mapId: string,
		private nations: Nation[],
	) {
		const world = mapId === "zBgFOr";
		this.width = world ? 2560 : 1280;
		this.owners = new Uint16Array(this.width * this.height);
		this.land = new Land(this.owners, this.width, world);
		for (const [i, nation] of nations.entries()) {
			for (let j = 0; j < nation.runs.length; j += 2)
				this.owners.fill(i + 1, nation.runs[j], nation.runs[j + 1] + 1);
		}
		this.ctx = canvasContext(canvas);
		this.base.onload = () => this.draw(this.index, this.dark);
		this.base.src = "/atlas/" + (world ? "world" : "europe") + "/base.webp";
	}
	dispose() {
		this.base.onload = null;
		this.base.removeAttribute("src");
		this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
	}

	draw(index: number, dark: boolean) {
		this.index = index;
		this.dark = dark;
		const {width, height, ctx, owners} = this;
		const {width: w, height: h} = this.canvas;
		const nation = this.nations[index];
		const spine = nation ? this.land.spine(index + 1, new Set(nation.runs)) : undefined;
		const wrap = width !== height;
		// Fill the landscape print. Europe is a bounded region, whereas the
		// world can scroll seamlessly across the date line.
		const fit = Math.max(w / width, h / height);
		const scale = spine ? Math.min(9, Math.max(fit, h / (spine.size * 1.23))) : fit;
		const cx = spine?.anchor.x ?? width / 2,
			cy = spine?.anchor.y ?? height / 2;
		const origin = cx - w / (2 * scale);
		const left = wrap ? origin : Math.max(0, Math.min(width - w / scale, origin));
		const top = Math.max(0, Math.min(height - h / scale, cy - h / (2 * scale)));
		const inks = dark
			? [
					[40, 68, 83],
					[99, 78, 74],
					[79, 88, 79],
					[83, 78, 90],
					[111, 95, 70],
					[64, 81, 82],
				]
			: [
					[148, 184, 194],
					[209, 169, 143],
					[190, 194, 152],
					[193, 172, 165],
					[225, 198, 147],
					[182, 199, 189],
				];
		const selected = dark ? [184, 73, 40] : [240, 119, 79];
		const print = ctx.createImageData(w, h);
		for (let y = 0; y < h; y++) {
			let last = -1;
			const row = Math.floor(top + y / scale) * width;
			for (let x = 0; x < w; x++) {
				let col = Math.floor(left + x / scale);
				if (wrap && spine) col = (col + width) % width;
				const cell = row + col;
				const owner = col < 0 || col >= width ? 0 : owners[cell];
				const ink = !owner ? inks[0] : !spine ? inks[2] : owner === index + 1 ? selected : inks[1 + (owner % 5)];
				const edge =
					(x && last !== owner) ||
					(y && owner && owners[cell - width] !== owner && Math.floor(top + (y - 1) / scale) * width !== row);
				const shade = edge ? (dark ? 25 : -56) : 0;
				const i = (y * w + x) * 4;
				print.data[i] = ink[0] + shade;
				print.data[i + 1] = ink[1] + shade;
				print.data[i + 2] = ink[2] + shade;
				print.data[i + 3] = 255;
				last = owner;
			}
		}
		ctx.putImageData(print, 0, 0);
		if (this.base.naturalWidth) {
			ctx.save();
			ctx.globalCompositeOperation = "soft-light";
			ctx.globalAlpha = 0.72;
			const render = (offset: number) =>
				ctx.drawImage(this.base, (offset - left) * scale, -top * scale, width * scale, height * scale);
			render(0);
			if (wrap && spine && left < 0) render(-width);
			if (wrap && spine && left + w / scale > width) render(width);
			ctx.restore();
		}
		if (spine) {
			ctx.lineWidth = 3;
			ctx.strokeStyle = "#f5efdf";
			ctx.fillStyle = "#19272b";
			for (const r of [14, 27]) {
				ctx.beginPath();
				ctx.arc((cx - left) * scale, (cy - top) * scale, r, 0, 2 * Math.PI);
				if (r === 14) ctx.fill();
				ctx.stroke();
			}
		}
	}
}
