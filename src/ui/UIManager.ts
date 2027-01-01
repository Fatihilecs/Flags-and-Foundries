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
import {mapDetails} from "../renderer/MapDetails";
import type {UIElement} from "./UIElement";
import {InvalidArgumentException} from "../util/Exceptions";
import {getSetting, getSettingObject, registerSettingListener} from "../util/settings/UserSettingManager";
import {ContentField} from "./type/ContentField";

const index: Map<string, UIElement> = new Map();
const openElements: Set<string> = new Set();

/**
 * Registers a UI element.
 * @param name The name of the UI element
 * @param element The UI element
 */
export function registerUIElement(name: string, element: UIElement) {
	if (index.has(name)) {
		throw new InvalidArgumentException(`UI element with name ${name} is already registered`);
	}
	index.set(name, element);
}

/**
 * Hides a UI element.
 * @param name The name of the UI element
 */
export function showUIElement(name: string) {
	const element = index.get(name);
	if (element) {
		if (openElements.has(name)) return;
		element.showListeners.broadcast();
		openElements.add(name);
	} else {
		console.warn(`UI element with name ${name} is not registered`);
	}
}

/**
 * Hides a UI element.
 * @param name The name of the UI element
 */
export function hideUIElement(name: string) {
	const element = index.get(name);
	if (element) {
		if (!openElements.has(name)) return;
		element.hideListeners.broadcast();
		openElements.delete(name);
	} else {
		console.warn(`UI element with name ${name} is not registered`);
	}
}

/**
 * Hides all UI elements.
 */
export function hideAllUIElements() {
	openElements.forEach(hideUIElement);
}

/**
 * Gets a UI element by its name.
 * @param name The name of the UI element
 * @returns The UI element
 * @throws InvalidArgumentException if the UI element is not registered
 */
export function getUIElement(name: string): UIElement {
	const element = index.get(name);
	if (!element) {
		throw new InvalidArgumentException(`UI element with name ${name} is not registered`);
	}
	return element;
}

/**
 * Gets the top UI element.
 * @returns The top UI element or null if none are open
 */
export function getTopUIElement(): UIElement | null {
	const element = Array.from(openElements).pop();
	return element ? getUIElement(element) : null;
}

registerSettingListener("theme", theme => {
	if (getSettingObject("theme").isInitialized()) {
		const old = getSetting("theme");
		document.documentElement.classList.remove("theme-" + (old.style ?? old.id));
	}
	document.documentElement.classList.add("theme-" + (theme.style ?? theme.id));
	mapDetails.print = theme.id === "foundry";
});


/**
 * Loads a static UI element by its id.
 * @param id The id of the static UI element
 * @throws InvalidArgumentException if the id is not a valid static UI element
 */
export function loadStaticElement(id: string) {
	const element = document.getElementById(id);
	if (!element) {
		throw new InvalidArgumentException(`Element with id ${id} is not a valid static UI element`);
	}
	element.style.position = "absolute";
	element.style.width = "100%";
	element.style.height = "100%";
	registerUIElement(id, new ContentField(element, element));
}