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
// A narrow publication check. Manual review and upstream attribution are still required.
import fs from "node:fs";
import path from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
const files=execFileSync("git",["ls-files","-z"],{encoding:"utf8"}).split("\0").filter(Boolean);
if(!files.includes("LICENSE.md")||!files.includes("THIRD_PARTY_MIT.txt")) throw Error("Stage the candidate and preserve notices.");
import {notices, noticeText} from "./notices.mjs";
for (const file of notices) {
 if (!files.includes(file) || !fs.readFileSync(file, "utf8").trim()) throw Error("Missing notice: " + file);
}
if (noticeText !== fs.readFileSync("resources/atlas/foundry/LICENSE.txt", "utf8")) {
 throw Error("In-game license bundle differs from project notices. Run node scripts/sync-notices.mjs");
}
const markers=[
 /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/,
 /(?:gh[pousr]_|github_pat_|AKIA|AIza)[A-Za-z0-9_-]{16,}/,
 /(?:password|passwd|api[_-]?key|client[_-]?secret|access[_-]?token)\s*[:=]\s*["'][^"'\n]{12,}["']/i,
 /https?:\/\/[^/\s:]+:[^/\s@]+@/,
 /(?:\/home\/user\/|\/storage\/emulated\/|\/mnt\/data\/|\/root\/\.local\/)/,
 /M0 0H31V258L0 284Z[M]44 0H296/
];
const blocked=/(?:^|\/)(?:\.env[^/]*|\.npmrc|build|out|node_modules|\.git|platforms|releases|BuildSeed\.java|catalog\.json|logo\.svg|emblem\.svg)(?:$|\/)|\.(?:map|aab|pfx|der|kdbx|pkcs12|7z|rar|tar|ipynb|p12|pem|key|keystore|jks|pass|gpg|zip|tgz|gz|exe|apk|asar|pack|mp4|wav|flac)$/i;
const permitted=JSON.parse(fs.readFileSync("docs/preview-hashes.json","utf8"));
const failures=Object.keys(permitted).filter(file => !files.includes(file));
for(const name of files){
 const meta=fs.lstatSync(name);
 if(!meta.isFile()||meta.size>10*1024*1024||blocked.test(name)){failures.push(name);continue;}
 const bytes=fs.readFileSync(name);
 if(/\.(webp|mp3|png|bin|ttf|woff|svg|jpg|ogg)$/i.test(name)){
  if(createHash("sha256").update(bytes).digest("hex")!==permitted[name])failures.push(name);
 }
 if(!bytes.includes(0)&&markers.some(re=>re.test(bytes.toString("utf8"))))failures.push(name);
 if(name.endsWith(".md")){
  for(const [,link] of bytes.toString().matchAll(/\]\(([^)]+)\)/g)){
   if(!/^(?:https?:|#)/.test(link)&&!fs.existsSync(path.resolve(path.dirname(name),link.split("#")[0])))failures.push(name+" → "+link);
  }
 }
}
if(failures.length) throw Error("Inspect before sharing:\n"+failures.join("\n"));
console.log("Checked",files.length,"tracked files for restricted paths, credentials, links and unreviewed media.");
