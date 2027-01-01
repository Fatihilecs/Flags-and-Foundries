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
import {GlobeProjection} from "./GlobeProjection";
import type {DragEventListener, MultiTouchEventListener, ScrollEventListener} from "../../event/InteractionManager";
import {interactionManager} from "../../event/InteractionManager";
import {mapTransformHandler} from "../../event/MapTransformHandler";
import {gameMap, isPlaying} from "../GameData";
import {windowResizeHandler} from "../../event/WindowResizeHandler";
import {gameInitRegistry, gameQuitRegistry} from "../Game";

/**
 * Default map navigation handler.
 * Controls the map position and zoom level.
 * @see MapTransformHandler
 */
class MapNavigationHandler implements ScrollEventListener, DragEventListener, MultiTouchEventListener {
	readonly globe = new GlobeProjection();
	private frame = 0;

	focus(target?: {x: number, y: number, size: number, zoom?: number}) {
		this.stopFlight();
		const update = this.globe.flight(target);
		const start = performance.now();
		const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const step = () => {
			const t = reduced ? 1 : Math.min(1, (performance.now() - start) / 520);
			update(t);
			mapTransformHandler.scale.broadcast();
			mapTransformHandler.move.broadcast();
			if (t < 1) this.frame = requestAnimationFrame(step);
		};
		step();
	}

	stopFlight() {
		cancelAnimationFrame(this.frame);
	}

	// Local tangent coordinates for legacy debug tools.
	get zoom() { return this.globe.zoom || 1; }
	get x() { return this.globe.centerX - (this.globe.longitude / this.globe.spanX + 0.5) * this.globe.width * this.zoom || 0; }
	get y() { return this.globe.centerY - (this.globe.latitude / this.globe.spanY + 0.5) * this.globe.height * this.zoom || 0; }

	enable() {
		this.globe.reset(gameMap.width, gameMap.height, window.innerWidth, window.innerHeight);
		mapTransformHandler.scale.broadcast();
		mapTransformHandler.move.broadcast();
		interactionManager.drag.register(this, -100);
		interactionManager.scroll.register(this, -100);
		interactionManager.multitouch.register(this, -100);
	}

	/**
	 * Disables the map navigation handler.
	 */
	disable() {
		this.stopFlight();
		interactionManager.drag.unregister(this);
		interactionManager.scroll.unregister(this);
		interactionManager.multitouch.unregister(this);
	}

	onScroll(x: number, y: number, delta: number): void {
		this.onMultiTouch(x, y, x, y, delta > 0 ? 1 / (1 + delta / 600) : 1 - delta / 600);
	}

	onMultiTouch(oldX: number, oldY: number, newX: number, newY: number, factor: number) {
		this.stopFlight();
		this.globe.transform(oldX, oldY, newX, newY, factor);
		mapTransformHandler.scale.broadcast();
		mapTransformHandler.move.broadcast();
	}

	test(_x: number, _y: number, _element: EventTarget | null): boolean {
		return true;
	}

	onDragStart(_x: number, _y: number): void {
	}

	onDragEnd(_x: number, _y: number): void {
	}

	onDragMove(x: number, y: number, dx: number, dy: number): void {
		this.stopFlight();
		this.globe.transform(x - dx, y - dy, x, y, 1);
		mapTransformHandler.move.broadcast();
	}

	/**
	 * Converts screen coordinates to map coordinates.
	 * @param x The x-coordinate on the screen.
	 */
	getMapX(x: number): number {
		return (x - this.x) / this.zoom;
	}

	/**
	 * Converts screen coordinates to map coordinates.
	 * @param y The y-coordinate on the screen.
	 */
	getMapY(y: number): number {
		return (y - this.y) / this.zoom;
	}

	isOnMap(x: number, y: number): boolean {
		return this.getIndex(x, y) >= 0;
	}

	getIndex(x: number, y: number): number {
		return this.globe.index(x, y);
	}
}

export const mapNavigationHandler = new MapNavigationHandler();

windowResizeHandler.register(() => {
	if (!isPlaying) return;
	mapNavigationHandler.stopFlight();
	mapNavigationHandler.globe.resize(window.innerWidth, window.innerHeight);
	mapTransformHandler.scale.broadcast();
	mapTransformHandler.move.broadcast();
});
gameInitRegistry.register(() => mapNavigationHandler.enable());
gameQuitRegistry.register(() => mapNavigationHandler.disable());