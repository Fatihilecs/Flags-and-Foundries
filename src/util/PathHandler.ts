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
import {handleAuthCallback} from "../network/NetworkAuthenticator";
import {showUIElement} from "../ui/UIManager";

//@module ui 1

const paths: Record<string, (params: URLSearchParams, path: string[]) => void> = {
	auth: handleAuthCallback
};

/**
 * Handle the current path.
 */
export function handlePath(): void {
	// Keep the project directory on reload, including when switching languages.
	if (location.pathname.endsWith("/") || location.pathname.endsWith("/index.html")) {
		showUIElement("MainMenu");
		return;
	}
	const path = window.location.pathname.match(/\/([^/]+)/);
	if (path === null || path[1] === undefined || !(path[1] in paths)) {
		// The offline WebView reloads this exact asset when the language changes.
		if (location.pathname !== "/index.html") window.history.replaceState(null, "", "/");
		showUIElement("MainMenu");
		return;
	}
	try {
		const params = new URLSearchParams(window.location.search);
		paths[path[1]](params, path.slice(2));
	} catch (e) {
		console.error(e);
		// The offline WebView reloads this exact asset when the language changes.
		if (location.pathname !== "/index.html") window.history.replaceState(null, "", "/");
		showUIElement("MainMenu");
	}
}

handlePath();