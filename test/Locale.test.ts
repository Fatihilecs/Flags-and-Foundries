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
