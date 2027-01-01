import fs from "node:fs";
export const notices = ["LICENSE.md", "THIRD_PARTY_MIT.txt", "src/map/codec/LICENSE",
 "src/network/protocol/LICENSE", "resources/atlas/flags/LICENSE", "resources/atlas/foundry/OFL.txt",
 "resources/fonts/OFL.txt", "THIRD_PARTY_LICENSES.md"];
export const noticeText = notices.map(file => fs.readFileSync(file, "utf8").trim()).join("\n\n-----\n\n") + "\n";
