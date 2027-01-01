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
const {readFileSync} = require("fs");

module.exports = async function (shader) {
	const readAsset = file => {
		const path = require("path").resolve("src/renderer/shader", file);
		this.addDependency(path);
		return readFileSync(path);
	};
	this.addContextDependency(require("path").resolve("resources/fonts"));
	return shader
		.replace(/load(Vertex|Fragment)Shader\("([^"]+)"\);/g, (_, type, file) => `load${type}Shader(\`${readAsset(file)}\`);`)
		.replace(/GameFont\.fromRaw\(ctx, *"([^"]+)", *"([^"]+)"\)/g, (_, image, data) => `GameFont.fromRaw(ctx, \`data:image/png;base64,${Buffer.from(readAsset(image)).toString("base64")}\`, "${encodeFontData(JSON.parse(readAsset(data)))}")`);
}

function encodeFontData(data) {
	const writer = new LazyWriter();
	writer.writeBits(16, data["chars"].length);
	for (const char of data["chars"]) {
		writer.writeBits(16, char["id"]);
		writer.writeBits(12, char["x"]);
		writer.writeBits(12, char["y"]);
		writer.writeBits(8, char["xoffset"] + 128);
		writer.writeBits(8, char["yoffset"] + 128);
		writer.writeBits(8, char["xadvance"]);
		writer.writeBits(8, char["width"]);
		writer.writeBits(8, char["height"]);
		const kernings = data["kernings"].filter(k => k["first"] === char["id"]);
		writer.writeBits(16, kernings.length);
		for (const kern of kernings) {
			writer.writeBits(16, kern["second"]);
			writer.writeBits(8, kern["amount"] + 128);
		}
	}
	writer.writeBits(8, data["common"]["lineHeight"]);
	return Buffer.from(writer.compress()).toString("base64");
}

class LazyWriter {
	length = 0;
	data = [];
	offset = 0;
	buffer;

	actuallyWriteBits(length, value) {
		for (let i = this.offset; i < this.offset + length; i++) {
			this.buffer[i >>> 3] |= ((value >>> i - this.offset) & 1) << (~i & 7);
		}
		this.offset += length;
	}

	writeBits(length, value) {
		if (length > 32) throw new Error("Cannot write more than 32 bits at a time");
		this.data.push(() => {
			this.actuallyWriteBits(length, value);
		});
		this.length += length;
	}

	compress() {
		this.offset = 0;
		this.buffer = new Uint8Array(Math.ceil(this.length / 8));
		for (const bit of this.data) {
			bit();
		}
		return this.buffer;
	}
}