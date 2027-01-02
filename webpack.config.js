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
const fs = require("fs");
const path = require("path");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const HtmlInlineScriptPlugin = require("html-inline-script-webpack-plugin");
const UiModuleLoader = require("./scripts/WebpackUIModuleLoader");
const SourceMapFixer = require("./scripts/SourceMapFixer");

// Serve individual pages on demand. A production build also copies the atlas
// next to index.html without including its binary payload in the JS bundle.
const atlasDir = path.resolve(__dirname, "resources/atlas");
const audioDir = path.resolve(__dirname, "resources/audio");
class AtlasAssets {
	apply(compiler) {
		compiler.hooks.afterEmit.tap("AtlasAssets", () => {
			if (!compiler.watchMode) {
				fs.cpSync(audioDir, path.join(compiler.options.output.path, "audio"), {recursive: true});
				fs.cpSync(atlasDir, path.join(compiler.options.output.path, "atlas"), {recursive: true});
			}
		});
	}
}

const {DefinePlugin} = require("webpack");


function findModules(dir) {
	const modules = [];
	for (const file of fs.readdirSync(dir)) {
		const filePath = path.join(dir, file);
		if (fs.statSync(filePath).isDirectory()) {
			modules.push(...findModules(filePath));
		} else {
			if (file.endsWith(".ts")) {
				const content = fs.readFileSync(filePath, "utf8");
				const match = content.match(/\/\/[^\S\r\n]*@module (.+)(?: (-?\d+))?/)
				if (!match) continue;
				modules.push({path: path.relative("./", filePath).replace(/\\/g, "/").replace(/\.ts$/, ""), priority: match[2] || 0});
			}
		}
	}
	return modules;
}

fs.mkdirSync("./build", {recursive: true});
fs.writeFileSync("./build/Loader.js", `window.addEventListener("load", () => {${findModules("./src").sort((a, b) => b.priority - a.priority)
	.map(file => `require("../${file.path}");`).join("")}});`);

module.exports = {
	entry: {
		main: "./build/Loader.js"
	},
	devtool: "source-map",
	output: {
		publicPath: "./",
		path: path.resolve(__dirname, './out'),
		filename: "[name]-bundle.js",
		sourceMapFilename: "[name].js.map"
	},
	resolve: {
		extensions: [".ts", ".js"],
	},
	module: {
		rules: [
			{
				test: /\.ts$/,
				use: ["ts-loader"]
			},
			{
				test: /\.ts$/,
				use: ["map-loader"],
				include: path.resolve(__dirname, "./src/map/MapRegistry.ts")
			},
			{
				test: /\.ts$/,
				use: ["theme-loader"],
				include: path.resolve(__dirname, "./src/renderer/GameTheme.ts")
			},
			{
				test: /\.ts$/,
				use: ["shader-loader"],
				include: path.resolve(__dirname, "./src/renderer/shader/ShaderManager.ts")
			}
		]
	},
	resolveLoader: {
		alias: {
			"map-loader": path.resolve(__dirname, "./scripts/map-loader.js"),
			"theme-loader": path.resolve(__dirname, "./scripts/theme-loader.js"),
			"shader-loader": path.resolve(__dirname, "./scripts/shader-loader.js"),
		}
	},
	plugins: [new HtmlWebpackPlugin({
		template: "./src/template.html",
		cache: false
	}), new HtmlInlineScriptPlugin(), new UiModuleLoader(), new AtlasAssets(), new SourceMapFixer(), new DefinePlugin({
		"process.env.BUILD_CLIENT_HASH": JSON.stringify("community-0.1.2"),
		"process.env.BUILD_GAME_SERVER": JSON.stringify("http://127.0.0.1:8080")
	})],
	devServer: {
		hot: false,
		static: [
			{directory: atlasDir, publicPath: "/atlas", watch: false, serveIndex: false},
			{directory: audioDir, publicPath: "/audio", watch: false, serveIndex: false},
		],
		historyApiFallback: true,
		watchFiles: ["src/ui/element/static/**/*"],
		host: "127.0.0.1"
	}
};
