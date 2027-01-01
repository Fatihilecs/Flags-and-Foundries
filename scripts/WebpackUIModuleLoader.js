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
const HtmlWebpackPlugin = require("html-webpack-plugin");
const {readdirSync, readFileSync} = require("fs");
const {lookup} = require("mrmime");

class WebpackUIModuleLoader {
	// noinspection JSUnusedGlobalSymbols
	apply(compiler) {
		compiler.hooks.compilation.tap("UiModuleLoader", (compilation) => {
			compilation.fileDependencies.add(require("path").resolve("resources/base.css"));
			compilation.contextDependencies.add(require("path").resolve("src/ui/element/static"));
			HtmlWebpackPlugin.getHooks(compilation).alterAssetTagGroups.tapAsync("UiModuleLoader", (data, cb) => {
				console.log("Injecting UI modules...");
				if (!data.bodyTags) data.bodyTags = [];
				for (const file of readdirSync("src/ui/element/static")) {
					if (!file.endsWith(".html")) continue;
					data.bodyTags.push({
						tagName: "div",
						attributes: {
							id: file.replace(".html", ""),
							style: "display: none"
						},
						innerHTML: readFileSync("src/ui/element/static/" + file, "utf8").replace(/<ignore>.*?<\/ignore>/gs, "")
					});
				}

				//Inject CSS files
				const css = [readFileSync("resources/base.css", "utf8").replace(/\/\*.*?\*\//gs, "").replace(/\s+/g, " ")];
				for (const file of readdirSync("resources/themes")) {
					if (!file.endsWith(".css")) continue;
					const content = readFileSync("resources/themes/" + file, "utf8").replace(/\/\*.*?\*\//gs, "").replace(/\s+/g, " ");
					css.push(`.theme-${file.replace(".css", "")} { ${content} }`);
				}

				if (!data.headTags) data.headTags = [];
				data.headTags.push({
					tagName: "style",
					attributes: {
						type: "text/css"
					},
					// Keep the supplied print design's media queries, custom properties
					// and keyframe names intact. Its fonts are served on demand.
					innerHTML: processCssFiles(css) + "\n" + ["style", "edition", "motion", "game"].map(name => {
						const path = require("path").resolve("resources/foundry", name + ".css");
						compilation.fileDependencies.add(path);
						return readFileSync(path, "utf8");
					}).join("\n")
				});

				cb(null, data);
			});
		});
	}
}

function processCssFiles(files) {
	let variableCounter = 0;

	for (let i = 0; i < files.length; i++) {
		const root = findBlock(files[i], ":root");
		for (let j = 0; j < root.length; j++) {
			files[i] = files[i].replace(root[j], extractInner(root[j]));
		}
	}

	const variables = {};
	for (let i = 0; i < files.length; i++) {
		let file = files[i];

		file = file.replace(/@import [^;]+;/g, "");

		//const resources = file.match(/url\((.*?)\)/g);
		const resources = file.match(/(?<!@font-face\s*{[^{]*src:\s*)url\((.*?)\)/g);
		if (resources) {
			for (const resource of resources) {
				let url = resource.slice(4, -1);
				if (url.startsWith("'") || url.startsWith("\"")) {
					url = url.slice(1, -1);
				}
				if (variables[url]) {
					file = file.replace(resource, `var(--${variables[url]})`);
				} else {
					const name = `res-${Object.keys(variables).length}`;
					variables[url] = name;
					file = file.replace(resource, `var(--${name})`);
				}
			}
		}

		files[i] = file;
	}

	let vars = Object.entries(variables).map(([url, name]) => `--${name}: url(data:${lookup(url)};base64,${readFileSync("./" + url).toString("base64")});`).join(" ");

	let globalScope = [];
	for (let i = 0; i < files.length; i++) {
		const simpleAt = findBlock(files[i], "@media").concat(findBlock(files[i], "@supports"));
		for (let j = 0; j < simpleAt.length; j++) {
			files[i] = files[i].replace(simpleAt[j], "");
			globalScope.push(simpleAt[j].replace(extractInner(simpleAt[j]), files[i].match(/\.theme-[^{}\s]+/) + " { " + extractInner(simpleAt[j]) + " }"));
		}

		let identifierRules = [["@keyframes", "animation-name"], ["@counter-style", "list-style"]];
		for (const [identifier, property] of identifierRules) {
			const identifiers = findBlock(files[i], identifier);
			for (let j = 0; j < identifiers.length; j++) {
				files[i] = files[i].replace(identifiers[j], "");
				const name = identifiers[j].match(new RegExp(`${identifier}\\s+([^\\s{]+)`))[1];
				globalScope.push(identifiers[j].replace(name, `a${variableCounter}`));
				files[i] = files[i].replace(new RegExp(`${property}:\\s*${name}`, "g"), `${property}: a${variableCounter++}`);
			}
		}

		const fontFace = findBlock(files[i], "@font-face", true);
		for (let j = 0; j < fontFace.length; j++) {
			const fontFiles = fontFace[j].match(/url\((.*?)\)/g);
			files[i] = files[i].replace(fontFace[j], "");
			if (fontFiles) {
				for (let k = 0; k < fontFiles.length; k++) {
					let url = fontFiles[k].slice(4, -1);
					if (url.startsWith("'") || url.startsWith("\"")) {
						url = url.slice(1, -1);
					}
					fontFace[j] = fontFace[j].replace(fontFiles[k], `url(data:${lookup(url)};base64,${readFileSync("./" + url).toString("base64")});`);
				}
			}
			globalScope.push(fontFace[j]);
		}
	}

	return `:root { ${vars} } ${globalScope.join(" ")} ${files.join("\n")}`;
}

function findBlock(content, block, includeGlobal = false) {
	let results = [];
	let depth = 0;
	let start = -1;
	let startDepth = 0;
	for (let i = 0; i < content.length; i++) {
		if (content.slice(i, i + block.length) === block && (depth === 1 || includeGlobal && depth === 0)) {
			start = i;
			startDepth = depth;
		} else if (content[i] === "{") {
			depth++;
		} else if (content[i] === "}") {
			depth--;
			if (depth === startDepth && start !== -1) {
				results.push(content.slice(start, i + 1));
				start = -1;
			}
		}
	}
	return results;
}

function extractInner(block) {
	return block.slice(block.indexOf("{") + 1, block.lastIndexOf("}")).trim();
}

module.exports = WebpackUIModuleLoader;