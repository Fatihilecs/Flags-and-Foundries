import fs from "node:fs";
import {noticeText} from "./notices.mjs";
fs.writeFileSync("resources/atlas/foundry/LICENSE.txt", noticeText);
