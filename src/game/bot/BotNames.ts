// Short fictional state names for map labels. Each group follows its own
// spelling conventions. Keep this generator independent of simulation RNG.
const regions = [
	["Ald Arv Bel Cald Corv Dan Del Eld Est Flor Gal Hel Istr Lor Mar Nor Orv Sel Silv Tal Val Vel", "ara ena ia ona os an is oria"],
	["Alten Arns Breiten Falken Lindenau Freien Gold Hohen Linden Marien Nord Ost Raben Rhein Rosen Stein Tief West Winter Wolf", "berg burg feld hain heim mark tal wald"],
	["Ak Al Altın Ay Boz Demir Doğu Gök Gün Kara Kızıl Kut Mavi Sarı Taş Tunç Ulu Yel Yeşil", "bayır dağ deniz göl hisar kale kent kaya yurt"],
	["Bel Bor Bran Brest Dobr Drav Grod Jar Kaz Kras Mir Mor Vik Zor Rad Rost Slav Sokol Svet Vol", "ava en ov ograd ora on in ia"],
	["Ar Az Bas Dar Far Gül Har Kar Mehr Nav Nahr Nur Rav Rey Sam Sar Şah Zar", "abad an dara istan kand mir pura van"],
];

const given = "Adrian Alek Anton Bruno Clara Daniel Daria Elena Emil Felix Gabriel Hana Helena Ivan Julian Leon Lina Mara Marko Mira Nadia Nikolas Nora Oscar Rafael Sofia Victor Vera".split(" ");
const family = "Arden Bauer Belov Costa Darin Duran Falk Ferrer Fischer Laurent Lind Lund Marin Meyer Morel Navarro Novak Orlov Petrov Radu Reed Rossi Silva Stein Varga Vidal Weber Weiss".split(" ");
const local:Record<string,string[]> = {
	tr:["Selin Erdem","Kerem Aras","Deniz Karaca","Leyla Aydın","Murat Aksoy"],
	sy:["Sami Haddad","Lina Mansur","Tarık Halil"], gr:["Eleni Vassou","Nikos Alexiou"],
	de:["Klara Hoffmann","Jonas Berg"], fr:["Camille Garnier","Luc Moreau"],
	it:["Giulia Rinaldi","Matteo Conti"], gb:["Eleanor Hayes","Arthur Bennett"],
	us:["Adrian Brooks","Helen Foster"], ru:["Irina Morozova","Viktor Sokolov"],
	ua:["Olena Koval","Andriy Bondar"], es:["Inés Vega","Diego Serrano"],
	cn:["Lin Wei","Chen Rui"], jp:["Rina Mori","Ren Aoki"], ir:["Arman Nouri","Leila Farzan"],
	eg:["Nadia Hamdi","Karim Nasser"], in:["Anika Rao","Rohan Mehta"],
};

const states = regions.flatMap(([roots,endings]) =>
	roots.split(" ").flatMap(root => endings.split(" ").map(end => root+end)));
const key = (name:string) => name.trim().toLowerCase();

export function botNames(seed:number, humans:string[]) {
	const taken = new Set(humans.map(key));
	let state = (seed ^ 0x765abc19) >>> 0;
	function choose(n:number) {
		state = (Math.imul(state,1664525)+1013904223) >>> 0;
		return Math.floor(state/4294967296*n);
	}
	const pool = states.slice();
	let remaining = pool.length;
	function country() {
		while (remaining) {
			const i = choose(remaining);
			const name = pool[i];
			pool[i] = pool[--remaining];
			if (!taken.has(key(name))) {
				taken.add(key(name));
				return name;
			}
		}
		throw new Error("State name pool exhausted");
	}
	function leader(code:string) {
		const names = local[code];
		const first = names?.[choose(names.length)];
		if (first && !taken.has(key(first))) {
			taken.add(key(first));
			return first;
		}
		const total = given.length*family.length;
		for (let i=choose(total); ; i=(i+1)%total) {
			const name = given[Math.floor(i/family.length)]+" "+family[i%family.length];
			if (!taken.has(key(name))) {
				taken.add(key(name));
				return name;
			}
		}
	}
	return {country,leader};
}
