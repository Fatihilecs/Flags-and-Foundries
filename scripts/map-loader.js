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
const fs = require("node:fs");
const path = require("node:path");

// The community build never contacts a third-party map service.
module.exports = function registerMaps(source) {
 const entries = [["N858Os","Europe"],["zBgFOr","World"]];
 const author = {id:"upstream",service:"local",user_id:"",username:"WarFront.io Team",avatar_url:""};
 const code = entries.map(([id,name])=>{
  const filename=path.resolve("resources/maps",id+".bin");
  this.addDependency(filename);
  const bytes=fs.readFileSync(filename).toString("base64");
  return `mapRegistry.set("${id}",{name:"${name}",author:apiToUserAccount(${JSON.stringify(author)})});
mapCache.set("${id}", Uint8Array.from(atob("${bytes}"), c=>c.charCodeAt(0)));`;
 });
 return source.replace("// BUILD_MAPS_REGISTER",code.join("\n"));
};
