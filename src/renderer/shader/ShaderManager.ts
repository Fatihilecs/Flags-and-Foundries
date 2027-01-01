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
