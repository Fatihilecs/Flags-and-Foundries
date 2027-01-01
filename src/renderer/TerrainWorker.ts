import {dockDirections} from "../game/strategy/Coast";
import {planLanes} from "./SeaLanes";
import {weatherNoise} from "./Relief";

const worker = self as unknown as {postMessage:(data:unknown,transfer:ArrayBufferLike[])=>void};
self.onmessage = ({data}) => {
	if (data === "noise") {
		const noise = weatherNoise();
		worker.postMessage({noise},[noise.buffer]);
	} else {
		const lanes = planLanes(data);
		const docks = dockDirections(data.distanceMap,data.width,data.wrap);
		worker.postMessage({lanes,docks},[docks.buffer]);
	}
};
