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
import {graphics} from "../Graphics";
import {mapDetails} from "../MapDetails";
import {strategy} from "../../game/strategy/Strategy";
import {CityLabels, type LabelBox} from "../CityLabels";
import {siteBoxes} from "../ArmyLabels";
import type {GameGLContext} from "../GameGLContext";
import type {GameFont, GameTextEntry} from "../GameFont";
import {playerNameRenderingManager} from "../manager/PlayerNameRenderingManager";
import {clientPlayer, playerManager} from "../../game/player/PlayerManager";
import {gameRenderer, rendererContextGameplay, renderingContextInit} from "../GameRenderer";
import {BaseRendererLayer} from "./BaseRendererLayer";
import {getSetting} from "../../util/settings/UserSettingManager";
import {mapFontData, markerVertexShader, markerFragmentShader} from "../shader/ShaderManager";
import {mapNavigationHandler} from "../../game/action/MapNavigationHandler";
import {formatTroops} from "../../util/StringFormatter";

//@module renderer

class NameRenderer extends BaseRendererLayer {
	private font: GameFont;
	private cities: CityLabels;
	private program: WebGLProgram;
	private viewport: WebGLUniformLocation | null;
	private vao: WebGLVertexArrayObject;
	private buffer: WebGLBuffer;

	setup(context: GameGLContext) {
		this.cities = new CityLabels();
		this.program = context.requireProgram(markerVertexShader, markerFragmentShader, "Marker shader failed to init");
		this.viewport = context.raw.getUniformLocation(this.program,"viewport");
		this.buffer = context.createBuffer();
		const attribute = {buffer: this.buffer, size: 3, type: context.raw.FLOAT, stride: 32};
		this.vao = context.createVertexArray(this.program, {...attribute, name: "position"}, {...attribute, name: "color", offset: 12}, { ...attribute, name: "badge", size: 2, offset: 24 });
		for (const name of ["position","color","badge"]) {
			context.raw.vertexAttribDivisor(context.raw.getAttribLocation(this.program,name),1);
		}
		mapFontData(context).then(font => this.font = font).catch(error => console.error(error));
	}

	render(context: GameGLContext): void {
		const globe = mapNavigationHandler.globe;
		const toDraw: GameTextEntry[] = [];
		const markers: number[] = [];
		const theme = getSetting("theme");
		const w = context.viewWidth, h = context.viewHeight;
		// Reserve the fixed HUD corners and strength slider before placing
		// badges. Players precede bots in the manager's priority order.
		const occupied: LabelBox[] = mapDetails.hudBoxes.slice();
		const structures = siteBoxes(strategy, globe);
		occupied.push(...structures);
		for (const player of playerManager.getPlayers()) {
			if (!player.isAlive() || !player.getTerritorySize()) continue;
			if(mapDetails.civilizations&&strategy?.anchors.has(player.id)&&(globe.zoom<10 || strategy.settings.nations.length))continue;
			if(strategy?.settings.nations.length&&!strategy.anchors.has(player.id))continue;
			const data = playerNameRenderingManager.getPlayerData(player).getAnchor();
			if (!data) continue;
			const point = globe.project(data.x, data.y);
			if (!point || point.depth < 0.055) continue;
			const size = Math.min(128, data.size * globe.zoom * Math.sqrt(point.depth));
			if (point.x < -size || point.x > globe.centerX * 2 + size || point.y < -size || point.y > globe.centerY * 2 + size) continue;
			if (size < 28 || point.depth < 0.32) {
				// Keep a tiny starting territory legible at planetary scale.
				const diameter = player === clientPlayer ? 11 : Math.min(6, Math.max(3.5, globe.radius / 47));
				if (size < diameter && player.getTerritorySize() * globe.zoom ** 2 * point.depth < diameter ** 2) {
					const color = theme.getTerritoryColor(player.baseColor, player === clientPlayer).toRGB();
					markers.push(point.x / globe.centerX - 1, 1 - point.y / globe.centerY, diameter, color.r / 255, color.g / 255, color.b / 255, 0, Number(player === clientPlayer));
				}
				continue;
			}
			// Cap the screen footprint at close zoom so troop counts stay legible
			// without covering the whole valley as the territory expands.
			const labelSize = Math.min(44, Math.max(35,size*.7));
			const width = Math.max(48,Math.min(112,player.name.length * 6.8+6));
			const color = theme.getTerritoryColor(player.baseColor, player === clientPlayer).toRGB();
			const x = Math.round(point.x);
			let y = Math.round(point.y);
			const overlaps=(cy:number)=>structures.some(box=>x-width/2-6<box[2]&&x+width/2+6>box[0]&&cy-labelSize/2<box[3]&&cy+labelSize/2>box[1]);
			if(overlaps(y)&&strategy?.settings.nations.length)continue;
			if(overlaps(y)){
				const free=[y+51,y-61,y+80,y+115,y+150,y-170,y-240].find(cy=>cy>50&&cy<h-64&&!overlaps(cy));
				if(free===undefined)continue;
				y=free;
			}
			const l = x-width/2-6, r = x+width/2+6, t = y-labelSize/2, b = y+labelSize/2;
			if (player !== clientPlayer && (l<0 || t<0 || r>w || b>h ||
				occupied.some(box => l<box[2] && r>box[0] && t<box[3] && b>box[1]))) continue;
			occupied.push([l,t,r,b]);
			markers.push(x / globe.centerX - 1, 1 - y / globe.centerY, width + 12,
				color.r / 255,color.g / 255,color.b / 255,labelSize*.83+6,Number(player === clientPlayer));
			const box = {x:x-width/2, size:labelSize, width};
			toDraw.push({...box,string:player.name,y:y-labelSize/2+1+(graphics.armies?0:labelSize*.2),baselineBottom:true});
			if(graphics.armies)toDraw.push({...box,string:formatTroops(player.getTroops()),y:y+1});
		}
		this.cities.draw(globe,occupied);
		if (markers.length) {
			context.bind(this.program, this.vao);
			context.raw.uniform2f(this.viewport,w,h);
			context.bufferData(this.buffer, new Float32Array(markers), context.raw.STREAM_DRAW);
			context.calls++;
			context.triangles += markers.length/4;
			context.raw.drawArraysInstanced(context.raw.TRIANGLE_STRIP,0,4,markers.length/8);
		}
		if (this.font && toDraw.length) this.font.drawText(toDraw);
	}
}

export const nameRenderer = new NameRenderer();

renderingContextInit.register(id => id === rendererContextGameplay && gameRenderer.registerLayer(nameRenderer, 15));
