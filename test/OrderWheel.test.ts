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
import {test} from "node:test";
import {ok} from "node:assert/strict";
import {wheelLayout,wheelPosition} from "../src/ui/element/OrderWheel";

test("commands stay on screen, clear of the attack slider and separated",()=>{
	for(const [width,height] of [[320,568],[390,740],[640,320],[740,360],[1366,768]]){
		for(const x of [0,width/2,width])for(const y of [0,height/2,height]){
			const {top,left,size}=wheelLayout(x,y,width,height);
			ok(top>=0 && top+size<=height-68 && left>=0 && left+size<=width);
			for(let count=1;count<=6;count++)for(let i=0;i<count;i++){
				const a=wheelPosition(i,count);
				for(let j=0;j<i;j++){
					const b=wheelPosition(j,count);
					ok(Math.hypot(a.x-b.x,a.y-b.y)>32);
				}
			}
		}
	}
});

test("the selected border stays exposed beside or above the wheel when space allows",()=>{
	const wide=wheelLayout(422,195,844,390);
	ok(wide.left>422);
	const portrait=wheelLayout(195,370,390,740);
	ok(portrait.top>370);
});
