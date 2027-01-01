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
import {
	gameInitRegistry,
	gamePauseRegistry,
	gameQuitRegistry,
	gameResultRegistry,
	gameResumeRegistry,
	gameStartRegistry,
} from "../game/Game";
import {gameTicker} from "../game/GameTicker";
import {clientPlayer} from "../game/player/PlayerManager";
import {strategy, type MatchFeedback, type Strategy} from "../game/strategy/Strategy";
import {buildings, weapons} from "../game/strategy/Balance";
import {mapNavigationHandler as nav} from "../game/action/MapNavigationHandler";
import {Director} from "./Director";
import {mixer} from "./Mixer";
import type {Cue} from "./Sprites";

//@module ui

const seconds = () => performance.now() / 1000;
let director: Director | undefined;
let nextCheck = 0,
	nextDetail = 0,
	warning = false,
	result = false;

function panAt(g: Strategy, tile: number) {
	const point = nav.globe.project(g.x(tile) + 0.5, g.y(tile) + 0.5, true);
	if (!point || point.x < 0 || point.y < 0 || point.x > innerWidth || point.y > innerHeight) return;
	return (point.x / innerWidth) * 1.5 - 0.75;
}

function nearby(cue: Cue, tile: number, personal: boolean, gap: number) {
	if (!strategy || !mixer.audible || result) return;
	const zoom = nav.globe.zoom;
	if (!personal && zoom < 2) return;
	const pan = panAt(strategy, tile);
	if (pan === undefined && !personal) return;
	const level = personal ? (pan === undefined ? 0.52 : 0.88) : Math.min(0.43, zoom / 22);
	mixer.play(cue, level, pan, gap);
}

const feedback: MatchFeedback = {
	order(owner, action, tile) {
		if (clientPlayer.id !== owner) return;
		if (action in weapons) {
			director?.event("war", seconds());
			nearby("missile", tile, true, 600);
		} else if (action === "recall" || action === "move") mixer.play(action);
		else if (action === "ship") {
			director?.event("tension", seconds());
			nearby("sail", tile, true, 600);
		} else {
			if (action !== "remove") director?.event("industry", seconds());
			nearby(action in buildings ? "build" : action === "upgrade" ? "upgrade" : "remove", tile, true, 180);
		}
	},
	income(owner, train, tile) {
		if (owner !== clientPlayer.id) return;
		nearby("coin", tile, true, train ? 17000 : 12000);
	},
	diplomacy(from, to, cmd, accepted) {
		if (from !== clientPlayer.id && to !== clientPlayer.id) return;
		const hostile = cmd === "ban" || cmd === "betray";
		director?.event(hostile ? "tension" : "diplomacy", seconds());
		if (!accepted || hostile || cmd === "refuse" || cmd === "decline") mixer.play("reject", 0.77, 0, 1250);
		else if (cmd === "gold" || cmd === "trade") mixer.play("coin", 0.84, 0, 900);
		else if (cmd === "accept" || cmd === "support" || cmd === "open") mixer.play("accord", 0.78, 0, 1300);
		else if (from === clientPlayer.id) mixer.play("seal", 0.77);
		else mixer.play("offer", 0.72, 0, 4200);
	},
	advance(owner, target) {
		const own = owner === clientPlayer.id;
		if (!own && target !== clientPlayer.id) return;
		if (target === undefined) {
			mixer.play("steps", 0.62, 0, 680);
			return;
		}
		director?.event("war", seconds());
		mixer.play(own ? "attack" : "volley", own ? 0.91 : 0.66, 0, own ? 390 : 3500);
	},
	transport(owner, tile) {
		if (owner === clientPlayer.id) nearby("sail", tile, true, 680);
	},
	contact(owner, tile) {
		if (owner !== clientPlayer.id) return;
		director?.event("tension", seconds());
		nearby("alarm", tile, true, 3400);
	},
	shot(owner, target, tile, sunk) {
		const personal = owner === clientPlayer.id || target === clientPlayer.id;
		if (personal) director?.event("war", seconds());
		nearby(sunk ? "sink" : "cannon", tile, personal, personal ? 950 : 2800);
	},
	impact(tile, intercepted, owner, victim) {
		const personal = owner === clientPlayer.id || victim === clientPlayer.id;
		nearby(intercepted ? "intercept" : "blast", tile, personal, 1250);
	},
};

// Five samples around the view centre, at most twice per second. No work in the render loop.
function ambience(g: Strategy, now: number) {
	if (!mixer.audible || !mixer.levels.ambient) return;
	const zoom = nav.globe.zoom;
	if (zoom <= 0.88) {
		mixer.landscape(0, 0);
		return;
	}
	let water = 0,
		count = 0;
	for (const [x, y] of [
		[0.5, 0.5],
		[0.33, 0.5],
		[0.67, 0.5],
		[0.5, 0.36],
		[0.5, 0.64],
	]) {
		const tile = nav.globe.seaLevelIndex(x * innerWidth, y * innerHeight);
		if (tile < 0) continue;
		count++;
		if (g.world.water(tile)) water++;
	}
	mixer.landscape(count ? zoom : 0, count ? water / count : 0);
	if (zoom < 3 || now < nextDetail) return;
	nextDetail = now + 4;
	// Only audible, on-screen structures and vehicles may add a foreground layer.
	let closest = 2,
		pan = 0,
		cue: Cue | undefined;
	const consider = (tile: number, kind: Cue, weight = 1) => {
		const p = nav.globe.project(g.x(tile) + 0.5, g.y(tile) + 0.5, true);
		if (!p) return;
		const x = p.x / innerWidth - 0.5,
			y = p.y / innerHeight - 0.5;
		if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5) return;
		const distance = (x * x + y * y) * weight;
		if (distance >= closest) return;
		closest = distance;
		pan = x * 1.55;
		cue = kind;
	};
	for (const site of g.sites.values()) {
		if (!site.level) continue;
		if (site.kind === "factory") consider(site.tile, "works");
		if (site.kind === "port") consider(site.tile, "harbor");
		if (site.kind === "city") consider(site.tile, "town");
	}
	for (const train of g.trains) consider(g.position(train), "rail", 0.55);
	for (const ship of g.fleet) consider(ship.tile, "propeller", 0.6);
	for (const boat of g.world.boats()) consider(g.at(boat.getX(), boat.getY()), "propeller", 0.6);
	if (cue) {
		mixer.play(cue, Math.min(1, zoom / 8) * (1 - closest), pan, 10500);
		nextDetail = now + 12 + (g.now % 6);
	}
}

function update(ended = false) {
	if (!director || !strategy || result) return;
	const g = strategy,
		now = seconds(),
		id = clientPlayer.id;
	const urgent = (g.warnings.get(id)?.end ?? 0) > g.now;
	if (urgent && !warning) mixer.play("alarm", 1, 0, 2000);
	warning = urgent;
	const fronts = g.diplomacy.fronts.get(id)?.size ?? 0;
	mixer.setTrack(director.update(now, clientPlayer.getTerritorySize(), fronts, urgent, ended), ended);
	ambience(g, now);
}

gameInitRegistry.register(() => {
	result = warning = false;
	director = undefined;
	nextCheck = 0;
	nextDetail = seconds() + 3;
	mixer.scene(true);
	mixer.setTrack("opening", true);
});
gameStartRegistry.register(() => {
	director = new Director(seconds());
	if (strategy) strategy.feedback = feedback;
	mixer.play("flag", 0.78);
	update();
});
gameTicker.registry.register(() => {
	if (!director || result || gameTicker.isPaused || seconds() < nextCheck) return;
	nextCheck = seconds() + 0.5;
	update();
});
gamePauseRegistry.register(() => {
	if (director && !result) mixer.setPaused(true);
});
gameResumeRegistry.register(() => mixer.setPaused(false));
gameResultRegistry.register((outcome) => {
	result = true;
	mixer.scene(false);
	mixer.setTrack(
		!outcome.winners.length
			? "decline"
			: outcome.winners.some((p) => p.id === clientPlayer.id)
				? "victory"
				: "defeat",
		true,
	);
});
gameQuitRegistry.register(() => {
	if (strategy) delete strategy.feedback;
	director = undefined;
	result = false;
	mixer.scene(false);
	mixer.setTrack("menu", true);
});
mixer.onEnd = () => {
	if (result) mixer.end();
	else if (director) update(true);
	else mixer.setTrack(mixer.track, true);
};
