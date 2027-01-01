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
