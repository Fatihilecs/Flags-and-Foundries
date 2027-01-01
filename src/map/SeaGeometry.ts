// Match GlobeProjection: only the full 2:1 globe joins the date line.
export function wrapsSea(map: {width:number,height:number}) {
	return map.width === 2*map.height;
}
export function seaDelta(dx:number,width:number) {
	return dx > width/2 ? dx-width : dx < -width/2 ? dx+width : dx;
}
export function seaX(x:number,width:number) {
	return x < 0 ? x+width : x >= width ? x-width : x;
}
