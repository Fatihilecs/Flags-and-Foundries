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
import {messages} from "./Messages";

export const languages = {tr: "Türkçe", en: "English", de: "Deutsch", es: "Español"};
export type Language = keyof typeof languages;
const column = {en: 0, de: 1, es: 2};
const storageKey = "faf.language.v1";
const supported = (code: string): code is Language => Object.prototype.hasOwnProperty.call(languages, code);
export function resolveLanguage(preference: string, tags: readonly string[]): Language {
 if (supported(preference)) return preference;
 const first = (tags[0] || "").replace(/_/g,"-");
 const region = first.match(/^[a-z]{2,3}(?:-[a-z]{4})?-([a-z]{2}|[0-9]{3})\b/i)?.[1]?.toUpperCase();
 if (region === "TR") return "tr";
 if (region && ["DE","AT","LI"].includes(region)) return "de";
 if (region && "ES MX AR BO CL CO CR CU DO EC SV GQ GT HN NI PA PY PE PR UY VE 419".split(" ").includes(region)) return "es";
 if (region && "US GB AU NZ IE JM TT".split(" ").includes(region)) return "en";
 for (const tag of tags) {
  const language = tag.split(/[-_]/)[0].toLowerCase();
  if (supported(language)) return language;
 }
 return "en";
}
const browser = typeof window !== "undefined" && typeof document !== "undefined";
export function savedLanguage() {
 try {
  const value = localStorage.getItem(storageKey) || "";
  return supported(value) ? value : "auto";
 } catch { return "auto"; }
}
const android = browser && location.hostname === "appassets.androidplatform.net"
 ? new URLSearchParams(location.search).get("locale") : null;
const tags = browser ? [android, navigator.language, ...(navigator.languages || [])].filter((s): s is string => !!s) : ["tr"];
export const automatic = resolveLanguage("auto", tags);
export const language = resolveLanguage(savedLanguage(), tags);
export const locale = {tr:"tr-TR",en:"en-US",de:"de-DE",es:"es-ES"}[language];
export function tr(key: keyof typeof messages, ...args: (string | number)[]): string {
 const text = language === "tr" ? key : messages[key][column[language]];
 return args.length ? text.replace(/\{(\d+)\}/g, (_,i) => String(args[i])) : text;
}
export function setLanguage(value: string) {
 if (value !== "auto" && !supported(value)) return false;
 try {
  if (value === "auto") localStorage.removeItem(storageKey);
  else localStorage.setItem(storageKey, value);
  return true;
 } catch { return false; }
}
export function languageChanged() {
 return language !== resolveLanguage(savedLanguage(), tags);
}
// Resolve fixed HTML once, before the game mounts the static panels.
// Runtime labels use tr directly. Never rewrite player-supplied text.
function localizeMarkup() {
 document.documentElement.lang = language;
 if (language === "tr") return;
 const lookup = (value:string) => {
  const key=value.trim();
  return Object.prototype.hasOwnProperty.call(messages,key) ? value.replace(key,()=>tr(key as keyof typeof messages)) : value;
 };
 for(const root of document.querySelectorAll("#MainMenu,#GameHud")){
  const nodes=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  for(let node=nodes.nextNode();node;node=nodes.nextNode()){
   if(node.nodeValue) node.nodeValue=lookup(node.nodeValue);
  }
  for(const el of root.querySelectorAll("[title],[aria-label],[placeholder]")){
   for(const name of ["aria-label","placeholder","title"]){
    const value=el.getAttribute(name);
    if(value)el.setAttribute(name,lookup(value));
   }
  }
 }
}
if (browser) localizeMarkup();

export function pct(n: number | string) {
 return language === "tr" ? "%"+n : n+"%";
}
