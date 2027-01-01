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
// The print is made in two inks. The two receding axes share a 0.39 rise.
function drawMill(svg) {
	const I = "var(--print)",
		P = "var(--stock)",
		R = "var(--signal)",
		S = "var(--steel)",
		G = "var(--grey)",
		K = "var(--iron)",
		H = "url(#hatch)",
		D = "url(#dots)",
		F = "url(#fine)";
	let seed = 3702,
		rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	let art =
		'<defs><linearGradient id="lamp"><stop offset="0" stop-color="#ffc95c" stop-opacity="0"/><stop offset="1" stop-color="#ffdb87" stop-opacity=".6"/></linearGradient><pattern id="hatch" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><rect width="1.25" height="3" fill="' +
		I +
		'"/></pattern><pattern id="fine" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)"><rect width=".72" height="4" fill="' +
		I +
		'"/></pattern><pattern id="dots" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="1.5" cy="1.5" r=".86" fill="' +
		I +
		'"/></pattern></defs>';
	const group = (x, y, m = 1, n = m, o = 1) =>
			(art += '<g transform="translate(' + x + " " + y + ") scale(" + m + " " + n + ')" opacity="' + o + '">'),
		end = () => (art += "</g>"),
		path = (d, c = I, s = "none", w = 1) =>
			(art += '<path d="' + d + '" fill="' + c + '" stroke="' + s + '" stroke-width="' + w + '"/>'),
		rect = (x, y, w, h, c = I) =>
			(art += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '"/>'),
		ell = (x, y, r, h, c = I) =>
			(art += '<ellipse cx="' + x + '" cy="' + y + '" rx="' + r + '" ry="' + h + '" fill="' + c + '"/>'),
		ln = (x, y, a, b, c = I, w = 1) => path("M" + x + " " + y + "L" + a + " " + b, "none", c, w),
		axis = (x, y, k) => (art += '<g transform="matrix(1 ' + k + " 0 1 " + x + " " + y + ')">');
	function rail(x, y, w, h, k, c = I, step = 12) {
		axis(x, y, k);
		rect(0, -h, w, 1, c);
		rect(0, 0, w, 2, c);
		rect(0, -h * 0.49, w, 0.6, c);
		for (let j = 0; j <= w; j += step) rect(j, -h, 1, h, c);
		end();
	}
	function truss(x, y, w, h, k, N, c = I) {
		axis(x, y, k);
		rect(0, 0, w, 2.2, c);
		rect(0, h, w, 2.2, c);
		for (let j = 0; j < N; j++) {
			let t = (w / N) * j,
				b = t + w / N;
			ln(t, 0, b, h, c, 1.6);
			ln(t, h, b, 0, c, 0.9);
			rect(t, 0, 1.6, h, c);
		}
		end();
	}
	function crane(x, y, s) {
		group(x, y, s);
		path("M-20 0L-6-92H5L20 0H13L2-78H-3L-14 0Z");
		for (let i = 0; i < 5; i++) truss(-14 + i * 2, -14 * i - 16, 28 - i * 4, 14, 0, 1);
		rect(-10, -105, 19, 18);
		rect(-27, -92, 39, 4);
		path("M-23-89L-13-124H-9L9-99M-12-122L99-163M-12-122L-26-92", "none", I, 1.5);
		truss(-4, -100, 105, 7, -0.6, 10);
		rect(-27, -105, 10, 13);
		ln(99, -162, 99, -78);
		rect(97, -85, 4, 8);
		end();
	}
	function stack(x, y, h, w) {
		group(x, y, w / 42, h / 300);
		path("M-19 0H19L29 300H-29Z");
		path("M-15 3H-5L-10 300H-24Z", P);
		path("M-8 3H3L0 300H-17Z", S);
		path("M-10 3H4L0 300H-19Z", H);
		rect(-21, -1, 42, 7);
		rect(-19, 7, 38, 2);
		rect(-20, 14, 40, 3);
		for (let j = 0; j < 12; j++) {
			let b = 20 + j * 0.76;
			rect(-b, j * 22 + 21, b * 2, 1.5);
		}
		rect(22, 4, 1.4, 232);
		rect(28, 4, 1.4, 232);
		for (let i = 5; i < 226; i += 5.8) rect(22, i, 7, 1);
		for (let j of [35, 143]) {
			rail(-29, j, 61, 12, 0, I, 7);
			rect(-28, j, 60, 3);
			ln(31, j + 3, 22, j + 14, I, 2);
		}
		end();
	}
	function warehouse(x, y, l, dep, h, c = P, d = I, roof = G) {
		group(x, y);
		path("M0 0l" + l + " " + -0.39 * l + "v-" + h + "l-" + l + " " + 0.39 * l + "z", d, I, 1);
		path("M0 0l-" + dep + " " + -0.39 * dep + "v-" + h + "l" + dep + " " + 0.39 * dep + "z", c, I, 1);
		path(
			"M0 -" + h + "l-" + dep + " " + -dep * 0.39 + "l" + l + " " + -l * 0.39 + "l" + dep + " " + dep * 0.39 + "z",
			roof,
			I,
			1.5,
		);
		end();
	}
	function windows(x, y, n, m, k, w, h, c) {
		axis(x, y, k);
		for (let i = 0; i < n; i++)
			for (let j = 0; j < m; j++) {
				if (rand() < 0.095) continue;
				const lit = rand();
				art +=
					'<rect class="pane ' +
					(lit < 0.12 ? "light" + ((i + j) % 3) : "") +
					'" x="' +
					i * w +
					'" y="' +
					j * h +
					'" width="' +
					(w - 1.3) +
					'" height="' +
					(h - 1.35) +
					'" fill="' +
					(lit < 0.035 ? R : c) +
					'"/>';
			}
		end();
	}
	function pole(x, y, scale) {
		group(x, y, scale);
		path("M-5 0L-2-196H2L5 0ZM-3-184L-22-214H-20L0-187 20-214H22L3-184ZM-23-213H23V-210H-23Z");
		for (let i of [-21, -11, 11, 21]) {
			rect(i - 1, -221, 2, 8);
			rect(i - 2.1, -219, 4.2, 3);
		}
		rect(-2, -224, 4, 56);
		rect(-3, -226, 6, 4);
		rect(3, -176, 8, 17);
		end();
	}
	const layers = [];
	const layer = (name) => {
		layers.push([name, art]);
		art = "";
	};
	// Overlapping printing screens and a low, continuous mill skyline.
	ell(966, 353, 277, 277, "var(--sun)");
	group(0, 0, 1, 1, 0.15);
	ell(966, 353, 276, 276, D);
	end();
	for (let j = 0; j < 2; j++) {
		group(0, 0, 1, 1, j ? 0.54 : 0.24);
		let x = 450 + j * 65;
		while (x < 1470) {
			let w = rand() * 37 + 9,
				y = 524 - (x - 460) * 0.21 + rand() * 45 + j * 29;
			rect(x, y, w, 59, G);
			if (rand() > 0.6) rect(x + 5, y - 12, w * 0.4, 20, G);
			if (rand() > 0.75) rect(x + 3, y - rand() * 64, 5, 80, G);
			x += w * 0.84;
		}
		end();
	}
	group(575, 522, 0.77, 0.77, 0.68);
	crane(0, 10, 0.86);
	end();
	group(1210, 377, 1, 1, 0.78);
	crane(0, 0, 0.93);
	end();
	// Plumes are tapered banks with a scalloped, wind-blown edge.
	function plume(x, y, s, c) {
		group(x, y, s);
		art += '<g class="drift" style="--offset:-' + (x % 5) + 's">';
		path(
			"M-14 1Q-31-19 2-35 Q4-65 53-74 Q108-138 195-138 Q247-221 458-264L698-300V-138Q377-169 279-108 Q210-61 109-61Q82-34 36-25L14 1Z",
			c,
		);
		for (let i = 0; i < 123; i++) {
			let t = rand(),
				a = 550 * t - 3,
				r = 3 + rand() * (14 + 45 * t);
			let b = -(Math.pow(t, 0.75) * 239 + 13) + (rand() - 0.5) * (10 + t * 158);
			ell(a, b, r * 1.4, r, c);
		}
		for (let n = 0; n < 7; n++) {
			art += '<g class="roll" style="--phase:-' + n * 0.54 + 's">';
			ell(0, 0, 13, 15, c);
			ell(14, 4, 9, 10, c);
			end();
		}
		end();
		end();
	}
	layer("scenery");
	art += '<g class="smoke">';
	plume(1060, 222, 0.88, G);
	plume(944, 191, 0.92, S);
	plume(812, 150, 1.25, I);
	group(812, 150, 1, 1, 0.25);
	for (let j = 0; j < 70; j++) {
		let a = rand() * 350;
		ell(a + 31, -Math.pow(a / 550, 0.75) * 229 - 21 + rand() * 14, rand() * 19, rand() * 10, D);
	}
	end();
	end();
	layer("vapor");
	// Birds, cut out of a single stroke.
	for (let [x, y, r] of [
		[624, 288, 0.62],
		[682, 222, 0.73],
		[648, 267, 1],
		[699, 244, 0.5],
		[711, 203, 0.4],
		[677, 262, 0.45],
	]) {
		group(x, y, r);
		art += '<g class="bird" style="--delay:-' + (x % 13) * 0.6 + 's"><g class="flap">';
		path("M-13-5Q-6-6 0-1Q5-8 15-8Q5-5 0 3Q-6-3-13-5");
		end();
		end();
		end();
	}
	layer("flock");
	path("M303 770L847 458 1470 230V987H341Z", G);
	path("M252 800L694 523 1510 269V903H252Z", P);
	path("M256 848L697 541 1500 253V956H152Z", F);
	path("M256 848L745 572 1452 301V918H124Z", P);
	path("M442 800L1024 515 1470 321V905Z", G);
	path("M340 823L1158 487 1552 396V912Z", D);
	path("M310 860L1420 375V910Z", P);
	path("M639 502L1139 315 1499 324V510L927 706 576 559Z", I);
	// Far rolling mill, blast stacks and bridges.
	warehouse(1104, 465, 262, 154, 124, G, I, S);
	windows(1122, 360, 32, 4, -0.39, 7, 9, P);
	for (let j = 0; j < 5; j++) truss(1110 + j * 63, 383 - j * 24, 54, 24, -0.39, 4, P);
	stack(1060, 222, 214, 31);
	stack(944, 191, 268, 38);
	stack(812, 150, 321, 44);
	for (let i = 0; i < 3; i++) {
		let a = 841 + i * 40;
		path("M" + a + " 449v-91q0-22 21-22h91v48", "none", I, 16);
		path("M" + (a - 3) + " 448v-91q0-24 21-24h91v47", "none", P, 3);
	}
	truss(754, 312, 414, 23, -0.04, 22);
	rail(754, 312, 414, 11, -0.04);
	for (let x of [771, 895, 1006, 1135]) {
		rect(x, 320 - (x - 754) * 0.04, 6, 140);
		rect(x + 18, 320 - (x - 754) * 0.04, 4, 140);
		for (let j = 0; j < 4; j++) truss(x, 335 + j * 23 - (x - 754) * 0.04, 19, 23, 0, 1);
	}
	// Head house and pennant.
	warehouse(1132, 450, 92, 66, 193, P, I, G);
	windows(1074, 249, 5, 6, 0.39, 8, 10, I);
	windows(1140, 268, 9, 4, -0.39, 8, 11, P);
	rail(1066, 231, 66, 11, 0.39);
	rail(1132, 257, 92, 11, -0.39);
	rect(1147, 127, 3.2, 125);
	ell(1148.5, 126, 3, 3);
	layer("architecture");
	art +=
		'<path fill="' +
		R +
		'" d="M1151 131 Q1171 123 1196 132 T1250 131L1232 150 1252 170Q1226 178 1196 169T1151 171Z"><animate attributeName="d" dur="1.85s" repeatCount="indefinite" values="M1151 131 Q1171 123 1196 132 T1250 131L1232 150 1252 170Q1226 178 1196 169T1151 171Z;M1151 131 Q1171 140 1196 132 T1250 135L1232 155 1252 174Q1226 162 1196 171T1151 171Z;M1151 131 Q1171 123 1196 132 T1250 131L1232 150 1252 170Q1226 178 1196 169T1151 171Z"/></path>';
	layer("banner");
	warehouse(758, 485, 130, 55, 160, P, I, G);
	windows(710, 320, 6, 8, 0.39, 6, 8, I);
	windows(771, 333, 12, 5, -0.39, 7, 9, P);
	rail(703, 304, 55, 10, 0.39);
	// Three saw teeth. The roof pitch and three openings come from the emblem.
	const X = 630,
		Y = 519,
		N = 3,
		U = 99,
		L = 265;
	for (let j = 0; j < N; j++) {
		let a = X + j * U,
			b = Y + j * U * 0.39;
		group(a, b);
		path("M0-119L265-222.35 364-242 99-138Z", S, I, 2);
		path("M0-119L265-222.35 364-242 99-138Z", H);
		for (let i = 0; i < 10; i++) ln(i * 10, -119 - i * 1.9, 265 + i * 10, -222.35 - i * 1.9, P, 0.85);
		path("M99-138L364-242V-103L99 0Z", I, I, 1);
		windows(104, -134, 32, 4, -0.39, 8, 7, P);
		path("M0 0V-119L99-138V38.61Z", P, I, 2);
		path("M0-111L99-130V-119L0-106Z", I);
		axis(0, 0, 0.39);
		rect(0, -102, 99, 102, G);
		rect(0, -102, 99, 102, F);
		rect(0, -27, 99, 27, I);
		rect(0, -95, 99, 7, I);
		for (let x of [0, 48, 94]) {
			rect(x, -108, 5, 108, I);
			rect(x + 1, -108, 1.3, 107, P);
		}
		rect(8, -82, 34, 44, I);
		rect(54, -82, 34, 44, I);
		for (let x of [9, 55]) windows(x, -80, 5, 5, 0, 6.5, 8.3, P);
		rect(8, -23, 33, 6, P);
		rect(55, -23, 33, 6, R);
		end();
		end();
	}
	windows(935, 541, 31, 6, -0.39, 8, 10, S);
	for (let i = 0; i < 5; i++) {
		let a = 947 + i * 52,
			b = 624 - i * 20.28;
		axis(a, b, -0.39);
		rect(0, -43, 36, 43, P);
		rect(2, -40, 34, 40, K);
		rect(0, -7, 38, 7, I);
		end();
	}
	warehouse(1280, 548, 137, 137, 106, G, I, P);
	windows(1155, 414, 14, 6, 0.39, 8, 7, I);
	for (let i = 0; i < 4; i++) {
		let u = 1000 + i * 22;
		let tube =
			"M" + u + " " + (559 - 8.58 * i) + "v-71q0-16 16-22l" + (130 - 22 * i) + " " + -(130 - 22 * i) * 0.39;
		path(tube, "none", I, 8);
		path(tube, "none", G, 4);
	}
	for (let x of [580, 616]) {
		ell(x, 539, 21, 7, I);
		rect(x - 21, 469, 42, 71, I);
		rect(x - 19, 469, 11, 68, P);
		rect(x - 16, 469, 13, 69, H);
		ell(x, 469, 21, 7, P);
		ell(x, 469, 20, 5, I);
		rail(x - 20, 467, 40, 8, 0);
		rect(x - 22, 485, 44, 3, I);
		rect(x - 22, 509, 44, 3, I);
	}
	// Loading apron.
	for (let j = 0; j < 9; j++) {
		let x = 670 + rand() * 159,
			y = 568 + (x - 670) * 0.39 + rand() * 50;
		warehouse(x, y, 22 + rand() * 26, 16, 12, G, I, P);
	}
	// All vehicles use the same projection and contact line as the track.
	const grade = 0.39,
		gauge = 24,
		railY = (x) => 702 - (x - 842) * grade + gauge / 2;
	for (let j = 0; j < 3; j++) {
		axis(842, railY(842) + j * 56, -grade);
		rect(-560, -34, 1260, 46, G);
		rect(-560, -34, 1260, 46, F);
		for (let i = -48; i < 65; i++) ln(i * 12 - 23, -31, i * 12 + 26, 7, I, 3.6);
		for (let a of [-gauge, 0]) {
			rect(-560, a, 1260, 5, I);
			rect(-560, a, 1260, 1.4, P);
		}
		end();
	}
	const chassis = (dx, len) => {
		axis(dx, -grade * dx, -grade);
		rect(-7, -18, len + 14, 6, I);
		rect(0, -22, len, 10, I);
		for (let a of [12, len - 53]) {
			rect(a - 6, -17, 48, 8, I);
			for (let i = 0; i < 3; i++) {
				const xx = a + i * 16;
				ell(xx, -8, 7.7, 8, I);
				ell(xx, -8, 6.8, 7.2, S);
				ell(xx, -8, 5, 5.6, I);
				ell(xx, -8, 2, 2, P);
			}
			rect(a - 3, -9, 38, 2, K);
		}
		end();
	};
	function wagon(dx) {
		chassis(dx, 124);
		group(dx, -grade * dx);
		warehouse(0, -19, 124, 37, 48, I, I, P);
		axis(0, -19, -grade);
		rect(1, -44, 121, 34, K);
		rect(1, -44, 121, 34, H);
		for (let i = 0; i < 10; i++) rect(2 + i * 13, -47, 3, 41, I);
		rect(0, -7, 123, 2, S);
		rect(5, -40, 12, 4, P);
		end();
		path("M-30-81L87-126 116-115 -1-70Z", I);
		end();
	}
	const originX = 800;
	layer("apron");
	group(originX, railY(originX));
	art += '<g class="convoy">';
	for (let i = 4; i >= 0; i--) wagon(176 + 134 * i);
	chassis(0, 164);
	warehouse(0, -19, 164, 39, 10, I, I, G);
	warehouse(2, -29, 155, 39, 32, R, R, P);
	warehouse(99, -61 - grade * 97, 42, 39, 35, P, R, I);
	axis(2, -29, -grade);
	rect(0, -32, 155, 5, I);
	rect(0, -10, 155, 4, P);
	for (let i = 0; i < 8; i++) {
		rect(i * 11 + 4, -23, 9, 11, I);
		rect(i * 11 + 4, -18, 9, 1, S);
	}
	rect(97, -62, 42, 22, I);
	rect(100, -59, 16, 15, G);
	rect(119, -59, 15, 15, G);
	rect(94, -69, 49, 5, I);
	rect(144, -21, 5, 4, P);
	end();
	axis(60, -114, 0.39);
	rect(1, -18, 38, 21, I);
	rect(4, -15, 14, 14, G);
	rect(21, -15, 15, 14, G);
	rect(-4, -24, 47, 6, I);
	end();
	path("M56-138l49-19.11 47 18.33-49 19.11Z", I);
	rect(31, -103, 8, 21, I);
	rect(29, -104, 12, 5, I);
	rail(4, -31, 152, 17, -grade, I, 24);
	axis(-37, -44, 0.39);
	rect(0, -30, 39, 5, I);
	rect(0, -12, 39, 4, P);
	rect(-2, 1, 41, 9, I);
	for (let i = 0; i < 4; i++) ln(2 + i * 9, 1, 9 + i * 9, 9, P, 3);
	ell(18, -18, 7, 7, I);
	ell(18, -18, 4, 4, "#ffe59b");
	end();
	art += '<path class="beam" d="M-19-55L-147-26 -118 19Z" fill="url(#lamp)"/>';
	end();
	end();
	layer("trainLayer");
	// Trolley wires and poles cross the print.
	for (let [x, y, s] of [
		[478, 694, 0.58],
		[678, 781, 0.97],
		[1128, 779, 1.4],
	])
		pole(x, y, s);
	for (let j of [-1, 1]) {
		path("M316 819Q421 714 478 566 Q571 611 678 567 Q871 620 1128 472 Q1326 411 1576 210", "none", I, 1.2);
		path(
			"M" +
				(478 + j * 12) +
				" 567Q590 606 " +
				(678 + j * 21) +
				" 569Q924 590 " +
				(1128 + j * 30) +
				" 472L1480 306",
			"none",
			I,
			1.1,
		);
	}
	path("M875 854L1410 637V937H761Z", I);
	truss(927, 791, 540, 42, -0.39, 13);
	rail(928, 788, 540, 17, -0.39, I, 20);
	layer("wires");
	// Hot scale lifts from the furnace, cools, and fades.

	svg.innerHTML = layers
		.map(
			([name, content]) =>
				'<svg class="scene ' + name + '" viewBox="0 0 1280 800" preserveAspectRatio="none">' + content + "</svg>",
		)
		.join("");
	const paper = document.createElement("canvas");
	paper.width = paper.height = 320;
	let ctx = paper.getContext("2d"),
		noise = ctx.createImageData(320, 320);
	for (let i = 0; i < noise.data.length; i += 4) {
		let v = rand() > 0.5 ? 255 : 0;
		noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = v;
		noise.data[i + 3] = rand() * 14;
	}
	ctx.putImageData(noise, 0, 0);
	document.getElementById("menu").style.setProperty("--grain", "url(" + paper.toDataURL() + ")");
}

// One clock for the locomotive, the plume coming out of its stack and the hot metal.
export function createMill(mill, opts) {
	drawMill(mill);
	const train = mill.querySelector(".trainLayer"),
		flag = mill.querySelector(".banner");
	const spark = document.createElement("canvas");
	spark.className = "sparks";
	mill.appendChild(spark);
	const g = spark.getContext("2d"),
		gentle = matchMedia("(prefers-reduced-motion: reduce)");
	let seed = 673,
		id = 0,
		last = 0,
		elapsed = 0,
		zoom = 1;
	const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	const bits = Array.from({length: 84}, (_, i) => ({
		x: 472 + random() * 743,
		y: 485 + random() * 310,
		t: random(),
		span: 2.35 + random() * 3.7,
		gust: 45 + 180 * random(),
		rise: 205 + random() * 430,
		phase: random() * 6.28,
		w: i % 9 === 0 ? 3.9 : 1 + random() * 1.55,
	}));
	const sparks = Array.from({length: 36}, () => ({
		delay: random() * 0.44,
		vx: random() * 188 - 84,
		vy: 63 + random() * 153,
		life: 0.35 + random() * 0.77,
	}));
	const exhaust = Array.from({length: 18}, (_, j) => [j / 18, random() * 8 - 4, random() * 5 + 3]);
	const halo = document.createElement("canvas");
	halo.width = halo.height = 96;
	const glow = halo.getContext("2d"),
		gradient = glow.createRadialGradient(48, 48, 0, 48, 48, 48);
	gradient.addColorStop(0, "#ffef98");
	gradient.addColorStop(0.13, "#ffb02fd9");
	gradient.addColorStop(0.4, "#ff570b66");
	gradient.addColorStop(1, "#ff430000");
	glow.fillStyle = gradient;
	glow.fillRect(0, 0, 96, 96);
	function resizeArt() {
		const w = mill.clientWidth;
		if (!w) return;
		const d = Math.min(devicePixelRatio || 1, 1.6, 1500 / w);
		zoom = Math.max(1, 1060 / w);
		spark.width = Math.ceil(0.65 * w * d);
		spark.height = Math.ceil(mill.clientHeight * d);
		g.setTransform(spark.width / 832, 0, 0, spark.height / 800, (-448 * spark.width) / 832, 0);
	}
	const observer = new ResizeObserver(resizeArt);
	observer.observe(mill);
	window.addEventListener("resize", resizeArt);
	function position(t) {
		return 28 - 172 * Math.sin(t * 0.45);
	}
	function streak(x, y, dx, dy, w, color, alpha) {
		g.globalAlpha = alpha;
		g.strokeStyle = color;
		g.lineWidth = w * zoom;
		g.beginPath();
		g.moveTo(x, y);
		g.lineTo(x + dx * zoom, y + dy * zoom);
		g.stroke();
	}
	function furnace(t, x, y) {
		const phase = t % 3.65;
		if (phase > 1.65) return;
		g.globalAlpha = Math.max(0, Math.min(1, (1.3 - phase) * 1.4));
		g.drawImage(halo, x - 45, y - 42, 90, 84);
		for (const p of sparks) {
			const age = phase - p.delay;
			if (age <= 0 || age > p.life) continue;
			const a = x + age * p.vx,
				b = y - p.vy * age + 155 * age * age;
			const f = 1 - age / p.life;
			streak(
				a,
				b,
				p.vx * 0.028,
				(310 * age - p.vy) * 0.032,
				2,
				f > 0.52 ? "#ffdf62" : "#ff5016",
				Math.min(1, f * 2.5),
			);
		}
	}
	function draw(t) {
		const dx = position(t);
		train.style.transform = "translate(" + dx / 12.8 + "%," + (-dx * 0.39) / 8 + "%)";
		if (!opts.dust) return;
		g.clearRect(447, -1, 834, 802);
		// The exhaust follows the stack's actual position at the instant of emission.
		g.fillStyle = opts.dark ? "#a1acaa" : "#233439";
		for (const [offset, bias, r] of exhaust) {
			const a = (t * 0.82 + offset) % 1,
				h = position(t - a / 0.82);
			const x = 835 + h + 68 * a * a + bias * a,
				y = 625 - h * 0.39 - 86 * a;
			g.globalAlpha = 0.76 * (1 - a);
			g.beginPath();
			g.arc(x, y, r + 17 * a, 0, Math.PI * 2);
			g.fill();
		}
		furnace(t + 0.38, 702, 529);
		furnace(t + 2.25, 901, 607);
		furnace(t + 1.7, 801, 568);
		for (let i = 0; i < bits.length; i++) {
			const b = bits[i],
				k = (t / b.span + b.t) % 1;
			const angle = k * 8 + b.phase;
			const x = b.x + k * b.gust + Math.sin(angle) * 25,
				y = b.y - k * b.rise + Math.cos(angle) * 12;
			if (x > 1290 || y < 0) continue;
			const alpha = Math.min(1, k * 8, (1 - k) * 5) * (0.74 + 0.25 * Math.sin(angle * 2));
			const z = b.w * zoom;
			if (i % 3 === 0) {
				g.globalAlpha = alpha * (opts.dark ? 0.82 : 0.56);
				g.drawImage(halo, x - z * 4, y - z * 4, z * 8, z * 8);
			}
			const ink = i % 3 === 0 ? "#ffcf55" : i % 3 === 1 ? "#ff5523" : opts.dark ? "#ffd98a" : "#d94017";
			streak(x, y, (0.8 + Math.cos(angle) * 1.5) * b.w, -b.w * (1.45 + 0.8 * Math.sin(angle)), b.w, ink, alpha);
		}
		g.globalAlpha = 1;
	}
	function step(now) {
		if (last && now - last < 30) {
			id = requestAnimationFrame(step);
			return;
		}
		if (last) elapsed += Math.max(0, Math.min(0.09, (now - last) / 1000)) * (gentle.matches ? 0.54 : 1);
		last = now;
		draw(elapsed);
		id = requestAnimationFrame(step);
	}
	function sync() {
		const live =
			mill.offsetWidth > 0 && opts.motion && !document.hidden && !document.querySelector("dialog[open]");
		if (live) flag.unpauseAnimations?.();
		else flag.pauseAnimations?.();
		if (id) cancelAnimationFrame(id);
		id = last = 0;
		if (!live) return;
		resizeArt();
		draw(elapsed);
		id = requestAnimationFrame(step);
	}
	return {
		sync,
		dispose() {
			if (id) cancelAnimationFrame(id);
			observer.disconnect();
			window.removeEventListener("resize", resizeArt);
			mill.replaceChildren();
			mill.parentElement.style.removeProperty("--grain");
		},
	};
}
