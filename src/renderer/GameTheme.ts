import type {TileType} from "../map/codec/MapCodec";
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- This is used in generated code
import {HSLColor} from "../util/HSLColor";
import {getSettingObject} from "../util/settings/UserSettingManager";

//@module ui

/**
 * All colors, fonts, and other theme-related properties should be passed through a theme object.
 * This allows for easy customization of the game's appearance.
 */
export type GameTheme = {
	readonly id: string;
	readonly style?: string;
	toString(): string;

	/**
	 * Get the color of a territory.
	 * @param color base player color
	 * @returns the color of the territory
	 */
	getTerritoryColor(color: HSLColor, local?: boolean): HSLColor;

	/**
	 * Get the border color of a territory.
	 * @param color base player color
	 * @returns the border color of the territory
	 */
	getBorderColor(color: HSLColor, local?: boolean): HSLColor;

	/**
	 * Get the color of a tile.
	 * @param tile the type of the tile
	 * @returns the color of the tile
	 */
	getTileColor(tile: TileType): HSLColor;

	/**
	 * Get the color of the background.
	 * @returns the color of the background
	 */
	getBackgroundColor(): HSLColor;

	/**
	 * Get the font of the game.
	 * @returns the font of the game
	 */
	getFont(): string;

	/**
	 * Get the list of shaders to use.
	 * @returns the list of shaders to use
	 * @internal
	 */
	getShaderArgs(): {name: string, args: {[key: string]: unknown}}[];
}

const registry: Record<string, GameTheme> = {};

/**
 * Registers a theme.
 * @param id the name of the theme
 * @param theme the theme
 */
export function registerTheme(id: string, theme: Omit<GameTheme, "id">) {
	registry[id] = {
		...theme,
		id,
		toString: function (this: GameTheme) {
			return this.id
		},
	}
}

/**
 * Retrieves a theme from the registry by its name.
 * @param id the name of the theme
 * @returns the theme
 */
export function getTheme(id: string): GameTheme {
	const theme = registry[id];
	if (!theme) {
		throw new Error(`Theme ${id} not found`);
	}
	return theme;
}

// The following lines are filled in by the build process
// BUILD_THEMES_REGISTER
// End of theme register block

// The same terrain, ownership and hit testing support both palettes. The
// ink is computed once per player while uploading the ownership texture.
function printColour(base: HSLColor, local = false) {
	if (local) return new HSLColor(14, .91, .58, .91);
	const hue = ((base.h % 360) + 360) % 360;
	const warm = hue < 76 || hue > 310;
	return new HSLColor(hue, warm ? .43 : .25, .72 + .045 * Math.cos(hue * Math.PI / 36), .91);
}
registerTheme("foundry", {
	...getTheme("pastel"),
	style: "pastel",
	getTerritoryColor: printColour,
	getBorderColor(base,local) {
		const ink = printColour(base,local);
		return new HSLColor(ink.h, ink.s * .74, ink.l * .48);
	},
});

getSettingObject("theme").fillOptions(registry);