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
