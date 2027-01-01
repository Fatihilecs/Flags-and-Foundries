/** All high-resolution text and preview layers require a 2D canvas. */
export function canvasContext(canvas: HTMLCanvasElement) {
	const context = canvas.getContext("2d");
	if (!context) throw new Error("Cannot initialize canvas " + canvas.id);
	return context;
}
