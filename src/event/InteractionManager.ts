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
import {PrioritizedEventHandlerRegistry} from "./PrioritizedEventHandlerRegistry";

const holdDuration = 480;

//TODO: Refactor this mess
/**
 * Manages interactions with the user.
 * This includes click, drag, scroll and hover events.
 *
 * All these events only apply to the topmost element at the given position.
 * @see PrioritizedEventHandlerRegistry
 *
 * @see ClickEventListener
 * @see DragEventListener
 * @see ScrollEventListener
 * @see HoverEventListener
 */
class InteractionManager {
	/** Registry for click event listeners. */
	click: PrioritizedEventHandlerRegistry<ClickEventListener> = new PrioritizedEventHandlerRegistry();
	/**
	 * Registry for press event listeners.
	 */
	press: PrioritizedEventHandlerRegistry<ClickEventListener> = new PrioritizedEventHandlerRegistry();
	/** Registry for drag event listeners. */
	drag: PrioritizedEventHandlerRegistry<DragEventListener> = new PrioritizedEventHandlerRegistry();
	/** Registry for scroll event listeners. */
	scroll: PrioritizedEventHandlerRegistry<ScrollEventListener> = new PrioritizedEventHandlerRegistry();
	/** Registry for multi-touch event listeners. */
	multitouch: PrioritizedEventHandlerRegistry<MultiTouchEventListener> = new PrioritizedEventHandlerRegistry();
	/** Registry for hover event listeners. */
	hover: PrioritizedEventHandlerRegistry<HoverEventListener> = new PrioritizedEventHandlerRegistry();
	/**
	 * Registry for keyboard event listeners.
	 */
	keyboard: PrioritizedEventHandlerRegistry<KeyboardEventListener> = new PrioritizedEventHandlerRegistry();
	draggable: Set<EventTarget> = new Set();
	private dragPending=false;
	foreign?: (x:number,y:number)=>boolean;
	private hold: PointerEvent | undefined;
	private holdTimer = 0;
	private holdFrame = 0;
	pressX: number = 0;
	pressY: number = 0;
	pressTarget: EventTarget | null = null;
	touchPoints: Map<number, { x: number, y: number }> = new Map();

	constructor() {
		document.addEventListener("pointerdown", this.onPointerDown, {passive: true});
		document.addEventListener("pointerup", this.onPointerUp, {passive: true});
		document.addEventListener("pointerleave", this.onPointerUp, {passive: true});
		document.addEventListener("pointercancel", this.onPointerUp, {passive: true});
		document.addEventListener("pointermove", this.onHover, {passive: true});
		document.addEventListener("wheel", this.onScroll, {passive: false});
		document.addEventListener("keydown", this.onKeyDown, {passive: false});
		document.addEventListener("keyup", this.onKeyUp, {passive: true});
	}

	private clearHold() {
		if (!this.hold) return;
		clearTimeout(this.holdTimer);
		cancelAnimationFrame(this.holdFrame);
		this.hold = undefined;
	}

	private openHold() {
		const down = this.hold;
		this.clearHold();
		if (down && this.foreign?.(down.x, down.y)) {
			this.pressTarget = null;
			this.dragPending = false;
		}
	}

	private onPointerDown(this: void, event: PointerEvent) {
		interactionManager.clearHold();
		if(event.button===2){
			interactionManager.pressTarget=null;
			if((event.target as HTMLElement)?.id==="GameHudContainer")interactionManager.foreign?.(event.x,event.y);
			return;
		}
		interactionManager.touchPoints.set(event.pointerId, {x: event.x, y: event.y});
		if (interactionManager.touchPoints.size > 1) {
			// Releasing a pinch must never spawn a player or initiate an attack.
			interactionManager.pressTarget = null;
			interactionManager.dragPending=false;
			return;
		}

		interactionManager.pressX = event.x;
		interactionManager.pressY = event.y;
		interactionManager.pressTarget = event.target;
		if (event.pointerType !== "mouse" && (event.target as HTMLElement)?.id === "GameHudContainer") {
			interactionManager.hold = event;
			// Let pending input (including a quick release) run before showing
			// the wheel when a slow render frame delayed the timeout.
			interactionManager.holdTimer = window.setTimeout(() => {
				interactionManager.holdFrame = requestAnimationFrame(() => interactionManager.openHold());
			}, holdDuration);
		}

		if (event.target && interactionManager.draggable.has(event.target)) {
			interactionManager.dragPending=true;
		}
		interactionManager.press.choose(event.x, event.y, event.target);
		interactionManager.press.call(l => l.onClick(event.x, event.y));
	}

	private onPointerUp(this: void, event: PointerEvent) {
		if (!interactionManager.touchPoints.delete(event.pointerId)) return;
		const down = interactionManager.hold;
		if (down?.pointerId === event.pointerId) {
			// A long press can also end before the timer gets CPU time. Use
			// device timestamps so it never turns into a short attack tap.
			if (event.type === "pointerup" && event.timeStamp - down.timeStamp >= holdDuration)
				interactionManager.openHold();
			else interactionManager.clearHold();
		}
		if (interactionManager.touchPoints.size > 0) {
			if (interactionManager.touchPoints.size === 1) {
				const point = interactionManager.touchPoints.values().next().value as { x: number, y: number };
				interactionManager.pressX = point.x;
				interactionManager.pressY = point.y;
			}
			return;
		}

		interactionManager.dragPending=false;

		if (interactionManager.drag.has()) {
			interactionManager.drag.call(l => l.onDragEnd(event.x, event.y));
			interactionManager.drag.reset();
		} else if (event.type === "pointerup" && event.target === interactionManager.pressTarget) {
			interactionManager.click.choose(event.x, event.y, event.target);
			interactionManager.click.call(l => l.onClick(event.x, event.y));
		}
	}

	private onHover(this: void, event: PointerEvent) {
		if (interactionManager.touchPoints.size === 1 && interactionManager.touchPoints.has(event.pointerId)) {
			interactionManager.touchPoints.set(event.pointerId, {x: event.x, y: event.y});
		}
		if (interactionManager.dragPending && interactionManager.touchPoints.has(event.pointerId)) {
			if (Math.abs(event.x - interactionManager.pressX) + Math.abs(event.y - interactionManager.pressY) < 10) return;
			interactionManager.clearHold();
			interactionManager.startDrag();
		}

		if (interactionManager.touchPoints.size > 1) {
			interactionManager.checkMobileGesture(event);
			return;
		}

		interactionManager.drag.call(l => l.onDragMove(event.x, event.y, event.x - interactionManager.pressX, event.y - interactionManager.pressY));
		interactionManager.pressX = event.x;
		interactionManager.pressY = event.y;
		interactionManager.hover.choose(event.x, event.y, event.target);
		interactionManager.hover.call(l => l.onHover(event.x, event.y));
	}

	private startDrag(this: void) {
		interactionManager.dragPending=false;
		interactionManager.drag.choose(interactionManager.pressX, interactionManager.pressY, interactionManager.pressTarget);
		interactionManager.drag.call(l => l.onDragStart(interactionManager.pressX, interactionManager.pressY));
	}

	private onScroll(this: void, event: WheelEvent) {
		let delta = event.deltaY;
		if (event.ctrlKey) {
			event.preventDefault();
			delta *= 7;
		}
		interactionManager.scroll.choose(event.x, event.y, event.target);
		interactionManager.scroll.call(l => l.onScroll(event.x, event.y, delta));
	}

	private checkMobileGesture(this: void, event: PointerEvent) {
		if (interactionManager.touchPoints.size !== 2 || !interactionManager.touchPoints.has(event.pointerId)) return;
		const [oldPoint1, oldPoint2] = Array.from(interactionManager.touchPoints.values());
		interactionManager.touchPoints.set(event.pointerId, {x: event.x, y: event.y});
		const [newPoint1, newPoint2] = Array.from(interactionManager.touchPoints.values());

		const oldDistance = Math.hypot(oldPoint1.x - oldPoint2.x, oldPoint1.y - oldPoint2.y);
		const newDistance = Math.hypot(newPoint1.x - newPoint2.x, newPoint1.y - newPoint2.y);
		if (!oldDistance || !newDistance) return;
		const zoomFactor = newDistance / oldDistance;
		const oldCenterX = (oldPoint1.x + oldPoint2.x) / 2, oldCenterY = (oldPoint1.y + oldPoint2.y) / 2;
		const newCenterX = (newPoint1.x + newPoint2.x) / 2, newCenterY = (newPoint1.y + newPoint2.y) / 2;

		//TODO: Why are we choosing the multitouch listeners here?
		interactionManager.multitouch.choose(newCenterX, newCenterY, event.target);
		interactionManager.multitouch.call(l => l.onMultiTouch(oldCenterX, oldCenterY, newCenterX, newCenterY, zoomFactor));
	}

	private onKeyDown(this: void, event: KeyboardEvent) {
		const keys: Set<string> = new Set();
		if (event.altKey) keys.add("Alt");
		if (event.ctrlKey) keys.add("Control");
		if (event.metaKey) keys.add("Meta");
		if (event.shiftKey) keys.add("Shift");
		keys.add(event.key === event.key.toLowerCase() ? event.key.toUpperCase() : event.key); // This might be wrong for some keys
		interactionManager.keyboard.choose(interactionManager.pressX, interactionManager.pressY, event.target, keys);
		interactionManager.keyboard.call(l => l.onKeyDown(keys, interactionManager.pressX, interactionManager.pressY));
	}

	private onKeyUp(this: void, event: KeyboardEvent) {
		interactionManager.keyboard.call(l => l.onKeyUp(event.key === event.key.toLowerCase() ? event.key.toUpperCase() : event.key, interactionManager.pressX, interactionManager.pressY));
	}
}

/**
 * Listener for basic interactions.
 * This interface is not meant to be implemented directly.
 * Refer to the specific event listener interfaces instead.
 */
export interface BasicInteractionListener {
	/**
	 * Tests if the listener should receive events at the given position.
	 * @param x The screen x-coordinate of the event.
	 * @param y The screen y-coordinate of the event.
	 * @param element The element that received the event.
	 * @returns True if the listener should receive events at the given position.
	 */
	test(x: number, y: number, element: EventTarget | null): boolean;
}

/**
 * Listener for click events.
 *
 * Register a listener with the click registry to receive click events.
 * @see InteractionManager.click
 * @see PrioritizedEventHandlerRegistry.register
 */
export interface ClickEventListener extends BasicInteractionListener {
	/**
	 * Called when the user clicks at the given position.
	 * @param x The screen x-coordinate of the click.
	 * @param y The screen y-coordinate of the click.
	 */
	onClick(x: number, y: number): void;
}

/**
 * Listener for drag events.
 *
 * Register a listener with the drag registry to receive drag events.
 * @see InteractionManager.drag
 * @see PrioritizedEventHandlerRegistry.register
 */
export interface DragEventListener extends BasicInteractionListener {
	/**
	 * Called when the user starts dragging at the given position.
	 * @param x The screen x-coordinate of the drag start.
	 * @param y The screen y-coordinate of the drag start.
	 */
	onDragStart(x: number, y: number): void;

	/**
	 * Called when the user drags to the given position.
	 * @param x The screen x-coordinate of the drag move.
	 * @param y The screen y-coordinate of the drag move.
	 * @param dx The x-delta of the drag.
	 * @param dy The y-delta of the drag.
	 */
	onDragMove(x: number, y: number, dx: number, dy: number): void;

	/**
	 * Called when the user stops dragging at the given position.
	 * @param x The screen x-coordinate of the drag end.
	 * @param y The screen y-coordinate of the drag end.
	 */
	onDragEnd(x: number, y: number): void;
}

/**
 * Listener for scroll events.
 *
 * Register a listener with the scroll registry to receive scroll events.
 * @see InteractionManager.scroll
 * @see PrioritizedEventHandlerRegistry.register
 */
export interface ScrollEventListener extends BasicInteractionListener {
	/**
	 * Called when the user scrolls at the given position.
	 * @param x The screen x-coordinate of the scroll.
	 * @param y The screen y-coordinate of the scroll.
	 * @param delta The scroll delta.
	 */
	onScroll(x: number, y: number, delta: number): void;
}

/**
 * Listener for multi-touch events.
 *
 * Register a listener with the pinch registry to receive pinch events.
 * @see InteractionManager.pinch
 * @see PrioritizedEventHandlerRegistry.register
 */
export interface MultiTouchEventListener extends BasicInteractionListener {
	/**
	 * Called when the user interacts with multiple touch points.
	 * @param oldX The centered screen x-coordinate of the old touch points.
	 * @param oldY The centered screen y-coordinate of the old touch points.
	 * @param newX The centered screen x-coordinate of the new touch points.
	 * @param newY The centered screen y-coordinate of the new touch points.
	 * @param factor The zoom factor.
	 */
	onMultiTouch(oldX: number, oldY: number, newX: number, newY: number, factor: number): void;
}

/**
 * Listener for hover events.
 *
 * Register a listener with the hover registry to receive hover events.
 * @see InteractionManager.hover
 * @see PrioritizedEventHandlerRegistry.register
 */
export interface HoverEventListener extends BasicInteractionListener {
	/**
	 * Called when the user hovers at the given position.
	 * @param x The screen x-coordinate of the hover.
	 * @param y The screen y-coordinate of the hover.
	 */
	onHover(x: number, y: number): void;
}

export interface KeyboardEventListener {
	/**
	 * Tests if the listener should receive events at the given position.
	 * @param x The screen x-coordinate of the event.
	 * @param y The screen y-coordinate of the event.
	 * @param element The element that received the event.
	 * @param keys The keys that were pressed (one key + modifiers)
	 * @returns True if the listener should receive events at the given position.
	 */
	test(x: number, y: number, element: EventTarget | null, keys: Set<string>): boolean;

	/**
	 * Called when the user presses a key at the given position.
	 * @param keys The keys that were pressed (one key + modifiers)
	 * @param x The screen x-coordinate of the key press
	 * @param y The screen y-coordinate of the key press
	 */
	onKeyDown(keys: Set<string>, x: number, y: number): void;

	/**
	 * Called when the user releases a key at the given position.
	 * @param key The key that was released
	 * @param x The screen x-coordinate of the key release
	 * @param y The screen y-coordinate of the key release
	 */
	onKeyUp(key: string, x: number, y: number): void;
}

export enum InteractionType {
	CLICK,
	PRESS,
	DRAG,
	SCROLL,
	MULTITOUCH,
	HOVER,
	KEYBOARD
}

export type InteractionListeners = {
	[InteractionType.CLICK]: ClickEventListener,
	[InteractionType.PRESS]: ClickEventListener,
	[InteractionType.DRAG]: DragEventListener,
	[InteractionType.SCROLL]: ScrollEventListener,
	[InteractionType.MULTITOUCH]: MultiTouchEventListener,
	[InteractionType.HOVER]: HoverEventListener,
	[InteractionType.KEYBOARD]: KeyboardEventListener
}

export const interactionManager = new InteractionManager();
