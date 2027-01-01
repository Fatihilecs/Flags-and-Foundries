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
