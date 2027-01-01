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
// Preserve Strategy.dock priority (last matching neighbour, then seam).
// One byte per tile instead of an array of full tile indices.
export function dockDirections(distance: Int16Array, width: number, wrap: boolean) {
	const directions = new Uint8Array(distance.length);
	for (let i=0; i<distance.length; i++) {
		const x = i%width;
		if (i+width<distance.length && distance[i+width]<0) directions[i]=1;
		else if (i>=width && distance[i-width]<0) directions[i]=2;
		else if (x<width-1 && distance[i+1]<0) directions[i]=3;
		else if (x>0 && distance[i-1]<0) directions[i]=4;
		else if (wrap && x===0 && distance[i+width-1]<0) directions[i]=5;
		else if (wrap && x===width-1 && distance[i-width+1]<0) directions[i]=6;
	}
	return directions;
}

export function dockAt(tile:number, width:number, direction:number) {
	switch(direction) {
		case 1: return tile+width;
		case 2: return tile-width;
		case 3: return tile+1;
		case 4: return tile-1;
		case 5: return tile+width-1;
		case 6: return tile-width+1;
		default: return -1;
	}
}
