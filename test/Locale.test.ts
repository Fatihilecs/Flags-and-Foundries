import {strict as assert} from "node:assert";
import {test} from "node:test";
import {resolveLanguage, tr} from "../src/i18n/Locale";
import {messages} from "../src/i18n/Messages";

test("language selection respects manual choice, then region, then language", () => {
 assert.equal(resolveLanguage("es", ["tr-TR"]), "es");
 for(const [tag,expected] of Object.entries({"en-TR":"tr","en-DE":"de","fr-AT":"de","de-US":"en","en-MX":"es","es-ES":"es","de-CH":"de","es-419":"es","tr":"tr","ja-JP":"en"}))
  assert.equal(resolveLanguage("auto",[tag]),expected,tag);
 assert.equal(resolveLanguage("bogus",["fi-FI","de-DE"]),"de");
 assert.equal(resolveLanguage("auto",[]),"en");
});
test("localized messages preserve substitutions",()=>{
 const args=(v:string)=>(v.match(/\{\d+\}/g)??[]).sort();
 for(const [key,row] of Object.entries(messages)){
  assert.equal(row.length,3);
  for(const value of row){
   assert.deepEqual(args(value),args(key),key);
   if (key!=="Oyunu") assert.ok(value.trim(),key);
  }
 }
 assert.equal(tr("Devriye #{0}",7),"Devriye #7");
});
