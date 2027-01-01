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
import type {GameGLContext} from "../GameGLContext";
import {GameFont} from "../GameFont";

// Inline GLSL for the elevation atlas, map badges, atmosphere and ship programs.
export const textureCompositeVertexShader = (ctx: GameGLContext) => ctx.loadVertexShader("TextureCompositeShader.vert");
export const colorCompositeVertexShader = (ctx: GameGLContext) => ctx.loadVertexShader("ColorCompositeShader.vert");
export const compositeVertexShader = (ctx: GameGLContext) => ctx.loadVertexShader("CompositeShader.vert");
export const simpleTextureVertexShader = (ctx: GameGLContext) => ctx.loadVertexShader("SimpleTextureShader.vert");
export const mapGridLookupVertexShader = (ctx: GameGLContext) => ctx.loadVertexShader("MapGridLookupShader.vert");
export const mapGridCompositeVertexShader = (ctx: GameGLContext) => ctx.loadVertexShader("MapGridCompositeShader.vert");
export const msdfTextureVertexShader = (ctx: GameGLContext) => ctx.loadVertexShader("MSDFTextureShader.vert");

export const simpleTextureFragmentShader = (ctx: GameGLContext) => ctx.loadFragmentShader("SimpleTextureShader.frag");
export const mapRenderingFragmentShader = (ctx: GameGLContext) => ctx.loadFragmentShader("MapRenderingShader.frag");
export const globeFragmentShader = (ctx: GameGLContext) => ctx.loadFragmentShader("GlobeShader.frag");
export const territoryRenderingFragmentShader = (ctx: GameGLContext) => ctx.loadFragmentShader("TerritoryRenderingShader.frag");
export const linearLookupFragmentShader = (ctx: GameGLContext) => ctx.loadFragmentShader("LinearLookupShader.frag");
export const distanceMapFragmentShader = (ctx: GameGLContext) => ctx.loadFragmentShader("DistanceMapShader.frag");
export const msdfTextureFragmentShader = (ctx: GameGLContext) => ctx.loadFragmentShader("MSDFTextureShader.frag");
export const simpleColorFragmentShader = (ctx: GameGLContext) => ctx.loadFragmentShader("SimpleColorShader.frag");
export const constantColorFragmentShader = (ctx: GameGLContext) => ctx.loadFragmentShader("ConstantColorShader.frag");

export const mapFontData = async (ctx: GameGLContext) => await GameFont.fromRaw(ctx, "./../../../resources/fonts/overpass-regular.png", "./../../../resources/fonts/overpass-regular.json");
export const markerVertexShader = (ctx: GameGLContext) => ctx.loadVertexShader("MarkerShader.vert");
export const markerFragmentShader = (ctx: GameGLContext) => ctx.loadFragmentShader("MarkerShader.frag");
export const globeVertexShader = (ctx: GameGLContext) => ctx.loadVertexShader("GlobeShader.vert");
export const skyFragmentShader = (ctx: GameGLContext) => ctx.loadFragmentShader("SkyShader.frag");
export const cloudsFragmentShader = (ctx: GameGLContext) => ctx.loadFragmentShader("Clouds.frag");
export const shipVertexShader = (ctx: GameGLContext) => ctx.loadVertexShader("ShipShader.vert");
export const shipFragmentShader = (ctx: GameGLContext) => ctx.loadFragmentShader("ShipShader.frag");
export const atlasVertexShader = (ctx: GameGLContext) => ctx.loadVertexShader("AtlasShader.vert");
export const atlasFragmentShader = (ctx: GameGLContext) => ctx.loadFragmentShader("AtlasShader.frag");
export const cityVertexShader = (ctx: GameGLContext) => ctx.loadVertexShader("CityShader.vert");
