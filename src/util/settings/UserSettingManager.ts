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
import type {Setting, SettingCategory} from "./Setting";
import type {DebugRendererLayer} from "../../renderer/layer/debug/DebugRenderer";
import type {GameTheme} from "../../renderer/GameTheme";
import {SettingRegistry} from "./SettingRegistry";
import {MultiSelectSetting} from "./MultiSelectSetting";
import {SingleSelectSetting} from "./SingleSelectSetting";
import {StringSetting} from "./StringSetting";
import {gameServerAddress} from "../Constants";

export const categoryGeneral = {name: "General"} as SettingCategory;
export const interfaceGeneral = {name: "Game Interface"} as SettingCategory;
export const categoryAdvanced = {name: "Advanced"} as SettingCategory;

/**
 * Setting registry, all register calls need to be chained together
 */
const registry = SettingRegistry.init("wf")
	.register("theme", new SingleSelectSetting<GameTheme>("foundry", categoryGeneral))
	.registerString("player-name", "Unknown Player", null)
	.registerBoolean("hud-clock", true, interfaceGeneral)
	.registerString("country-fill", "#18272c", null)
	.registerString("country-outline", "#f4efdf", null)
	.register("game-server", StringSetting.asAddress(gameServerAddress, categoryAdvanced))
	.register("debug-renderer", MultiSelectSetting.init<DebugRendererLayer>(categoryAdvanced));

/**
 * Get a setting value
 * @param key identifier of the setting
 * @throws IllegalStateException if the setting has not been initialized
 */
export function getSetting<K extends SettingKey>(key: K): SettingType<K> {
	return registry.get(key).get() as SettingType<K>;
}

/**
 * Get a setting object
 * @param key identifier of the setting
 */
export function getSettingObject<K extends SettingKey>(key: K): typeof registry["registry"][K] {
	return registry.get(key);
}

/**
 * Update and save a setting value
 * @param key identifier of the setting
 * @param value new value
 */
export function updateSetting<K extends SettingKey>(key: K, value: SettingType<K>) {
	registry.get(key).set(value as never).save();
}

/**
 * Register a setting listener that will be called before the value is updated or initialized
 * @param key identifier of the setting
 * @param listener listener to register, argument is the new value of the setting
 */
export function registerSettingListener<K extends SettingKey>(key: K, listener: (value: SettingType<K>, obj: typeof registry["registry"][K]) => void) {
	registry.get(key).registerListener(listener as never);
}

export type SettingKey = keyof typeof registry["registry"];
export type SettingType<K extends SettingKey> = typeof registry["registry"][K] extends Setting<infer T> ? T : never;