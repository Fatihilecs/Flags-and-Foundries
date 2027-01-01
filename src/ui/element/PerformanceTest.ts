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
import {locale, tr} from "../../i18n/Locale";
import {startGame, quitGame} from "../../game/Game";
import {gameTicker} from "../../game/GameTicker";
import {gameRenderer} from "../../renderer/GameRenderer";
import {isPlaying} from "../../game/GameData";
import {mapFromId} from "../../map/MapRegistry";
import {GameMode} from "../../game/mode/GameMode";
import {spawnManager} from "../../game/player/SpawnManager";
import {strategy} from "../../game/strategy/Strategy";
import {defaults} from "../../game/strategy/Match";
import {mapNavigationHandler as nav} from "../../game/action/MapNavigationHandler";
import {mapTransformHandler} from "../../event/MapTransformHandler";
import {caps, recommend} from "../../performance/FrameStats";
import {profiler, type Report} from "../../performance/Profiler";
import {duration, stageLength, scenarioSeed, Scenario} from "../../performance/Scenario";
import {graphics, choices} from "../../renderer/Graphics";
import {button, closeSurface, dismissDialog, paragraph, showDialog, write} from "../foundry/Interface";
import {hideAllUIElements, showUIElement} from "../UIManager";
import {blockInteraction} from "../UIEventResolver";

const stages = [
	tr("Kara harekâtı"), tr("Deniz muharebesi"), tr("Nükleer saldırı"),
	tr("Şehir ayrıntıları"), tr("Hızlı kamera"),
];

type Result = Report & {
	countries: number; ships: number; missiles: number; settings: typeof graphics;
	viewport: number[]; seed: number; cap: number;
};
let previous: Result | undefined;
let running = false;
const number = new Intl.NumberFormat(locale, {maximumFractionDigits: 1});
const fmt = (n: number | null, unit = "") => n === null ? "—" : number.format(n) + unit;
const ms = (n: number | null) => fmt(n, " ms");

function chart(samples: number[]) {
	const root = document.createElement("div");
	root.className = "benchGraph";
	root.role = "img";
	root.setAttribute("aria-label", tr("Saniyeye göre FPS"));
	const max = Math.max(60, Math.ceil(Math.max(...samples) / 30) * 30);
	root.style.setProperty("--fps30", 3000 / max + "%");
	for (const [i, sample] of samples.entries()) {
		const bar = document.createElement("i");
		bar.title = (i + 1) + " s · " + fmt(sample, " FPS");
		if (sample < 29.5) bar.className = "slow";
		bar.style.height = Math.max(1, sample * 100 / max) + "%";
		root.append(bar);
	}
	return root;
}

function pair(title: string, value: string) {
	const item = document.createElement("div"), label = document.createElement("span"), stat = document.createElement("b");
	label.textContent = title;
	stat.textContent = value;
	item.append(label, stat);
	return item;
}

function result(run: Result) {
	const box = document.createElement("div");
	box.id = "benchmarkReport";
	const {stats, settings} = run;
	const advice = recommend(stats, run.phases, run.cap);
	const main = document.createElement("div");
	main.className = "benchMain";
	main.append(pair(tr("Ortalama FPS"), fmt(stats.fps)), pair(tr("En yavaş %1"), fmt(stats.low)), pair(tr("Kare süresi P95"), ms(stats.p95)));
	const graph = chart(run.graph);
	const axis = document.createElement("div");
	axis.className = "benchAxis";
	for (const tick of [0, 12, 24, 36, 48, 60]) {
		const el = document.createElement("span");
		el.textContent = tick + " s";
		axis.append(el);
	}
	const rows = document.createElement("div");
	rows.className = "benchStages";
	run.phases.forEach((phase, i) => rows.append(pair(stages[i], fmt(phase.fps, " FPS"))));
	const more = document.createElement("div");
	more.className = "benchDetails";
	more.append(
		pair(tr("Çizim CPU"), ms(run.cpu)), pair("GPU", ms(run.gpu)),
		pair(tr("Simülasyon / adım"), ms(run.simulation)), pair(tr("En yüksek JS belleği"), fmt(run.heap, " MiB")),
		pair(tr("Çizim / kare"), fmt(run.calls)), pair(tr("3B nesne / kare"), fmt(run.objects)),
		pair(tr("Ölçülen kare"), fmt(stats.frames)), pair(tr("50 ms üzeri kare"), fmt(stats.slow)),
		pair(tr("Çözünürlük · son kare"), run.width + "×" + run.height), pair(tr("FPS sınırı"), choices.fps[settings.fps]),
	);
	const note = advice ? tr("Önerilen sınır · {0} FPS", advice) :
		settings.resolution ? tr("Sabit 30 FPS doğrulanamadı. 3B çözünürlüğü otomatik modda tekrar deneyebilirsin.") :
			tr("Bu ayarlarda sabit 30 FPS doğrulanamadı.");
	const caption = paragraph(tr("{0} ülke · {1} gemi · {2} füze", run.countries, run.ships, run.missiles));
	caption.className = "benchCaption";
	const hint = paragraph(note + " " + tr("Ayarların değişmedi."));
	hint.className = "benchHint";
	box.append(caption, main, graph, axis, hint, rows, more,
		paragraph(tr("— işareti cihazın sunmadığı bir ölçümü gösterir. JS belleği toplam RAM kullanımını kapsamaz.")));
	const copy = button(tr("Sonuçları kopyala"), () => {
		const data = JSON.stringify({...run, suggestedFPS: advice || null}, null, 2);
		const manual = () => {
			const field = document.createElement("textarea");
			field.readOnly = true;
			field.value = data;
			field.setAttribute("aria-label", tr("Test sonuçları"));
			copy.replaceWith(field);
			field.select();
		};
		if (!navigator.clipboard?.writeText) return manual();
		void navigator.clipboard.writeText(data).then(() => write(copy, tr("Sonuçlar kopyalandı")), manual);
	});
	copy.id = "copyBenchmark";
	const actions = document.createElement("div");
	actions.className = "benchActions";
	actions.append(copy, button(tr("Tekrar dene"), launch, "row hot"));
	showDialog(tr("Test sonuçları"), [box, actions]);
}

export function showBenchmark() {
	if (isPlaying || running) return;
	const play = button(tr("Testi başlat"), launch, "row hot");
	play.id = "beginBenchmark";
	const items = [
		paragraph(tr("Dünya haritasında 500 ülke, kara ve deniz savaşları, nükleer saldırılar ve hızlı kamera geçişleri.")),
		paragraph(tr("Test mevcut ayarlarınla çalışır. Yükleme ve ısınma süreleri ölçüme dahil edilmez.")),
		paragraph(tr("Test sonuçları bu oturumda cihazında kalır.")), play,
	];
	const last = previous;
	if (last) {
		const view = button(tr("Son testi görüntüle"), () => result(last));
		view.id = "lastBenchmark";
		items.push(view);
	}
	showDialog(tr("Performans testi"), items);
}

async function launch() {
	if (isPlaying || running) return;
	running = true;
	dismissDialog();
	const overlay = document.createElement("dialog");
	overlay.id = "benchmarkRun";
	overlay.setAttribute("aria-label", tr("Performans testi"));
	const bar = document.createElement("div"), label = document.createElement("b"), count = document.createElement("span");
	const track = document.createElement("progress");
	track.max = duration;
	track.setAttribute("aria-label", tr("Performans testi"));
	label.textContent = tr("Harita hazırlanıyor");
	const cancel = button(tr("Testi durdur"), () => stop(), "benchStop");
	cancel.id = "cancelBenchmark";
	bar.append(label, count, cancel, track);
	overlay.append(bar);
	document.body.append(overlay);
	blockInteraction(overlay);
	overlay.showModal();

	let frame = 0, ended = false, started = false;
	const viewport = [innerWidth, innerHeight, devicePixelRatio];
	const settings = {...graphics};
	const interrupted = () => stop(tr("Ölçüm için oyunu ön planda tut ve ekran boyutunu değiştirme."));
	const visibility = () => { if (document.hidden) interrupted(); };
	const resize = () => {
		if (innerWidth !== viewport[0] || innerHeight !== viewport[1] || devicePixelRatio !== viewport[2]) interrupted();
	};
	const canvas = document.getElementById("gameCanvas");
	function stop(error?: string, data?: Result) {
		if (ended) return;
		ended = true;
		cancelAnimationFrame(frame);
		document.removeEventListener("visibilitychange", visibility);
		window.removeEventListener("resize", resize);
		canvas?.removeEventListener("webglcontextlost", interrupted);
		overlay.close();
		overlay.remove();
		if (started && isPlaying) {
			nav.stopFlight();
			dismissDialog();
			closeSurface();
			quitGame();
			hideAllUIElements();
			showUIElement("MainMenu");
		}
		running = false;
		if (data) result(previous = data);
		else if (error) showDialog(tr("Test tamamlanamadı"), [paragraph(error), button(tr("Tekrar dene"), launch)]);
	}
	overlay.oncancel = e => { e.preventDefault(); stop(); };
	document.addEventListener("visibilitychange", visibility);
	window.addEventListener("resize", resize);
	canvas?.addEventListener("webglcontextlost", interrupted);
	function failed(error: unknown) {
		if (ended) return;
		console.error("Performance test", error);
		stop(tr("Test yüklenemedi. Yeniden deneyebilirsin."));
	}

	try {
		const map = await mapFromId("zBgFOr");
		if (ended || isPlaying) return stop();
		started = true;
		// Ignore victory during this disposable match. All other game rules
		// (including conquest, AI, diplomacy and missile damage) remain active.
		class TestMode extends GameMode { getResult() { return null; } }
		startGame(map, new TestMode(), scenarioSeed, [{name: "Atlas"}], 0, true,
			{...defaults, nations: [], banned: [], bots: 499, gold: 400000});
		spawnManager.finalizeSelection();
		gameTicker.pause();
		nav.stopFlight();
		const game = strategy;
		if (!game || game.world.players.length !== 500) throw new Error("Invalid test world");
		const scene = new Scenario(game);
		label.textContent = tr("Isınma turu");
		const begin = performance.now();
		let index = -1, sweep = 0, last = -1, lastProgress = begin, next = 0;
		let flight: ReturnType<typeof nav.globe.flight> | undefined;
		function advance(now: number) {
			if (ended) return;
			// Wait for actual rendered frames. Slow shader compilers must not
			// advance the battle while faster devices are still in the menu.
			if (index < 0 && now - begin > 30000) return stop(tr("Test yüklenemedi. Yeniden deneyebilirsin."));
			if (now - begin < 2400 || gameRenderer.renderedFrames < 10) {
				frame = requestAnimationFrame(update);
				return;
			}
			if (index === -1) {
				profiler.startRun();
				gameTicker.resume();
			}
			const time = profiler.elapsed;
			if (time !== last) lastProgress = now;
			if (now - lastProgress > 10000) return stop(tr("Test yüklenemedi. Yeniden deneyebilirsin."));
			last = time;
			if (time >= duration) {
				const data = profiler.report();
				if (data.phases.length !== stages.length) return interrupted();
				return stop(undefined, {...data, countries: 500, ships: scene.deployed, missiles: scene.launched,
					settings, viewport, seed: scenarioSeed, cap: caps[settings.fps]});
			}
			const stage = Math.floor(time / stageLength);
			const segment = time % stageLength;
			const move = stage === 4 ? Math.floor(segment / 3000) : 0;
			if (stage !== index) {
				if (index >= 0) profiler.phase();
				index = stage;
				flight = nav.globe.flight(scene.stage(stage));
				write(label, stages[stage]);
				overlay.dataset["phase"] = String(stage);
			} else if (move !== sweep) {
				sweep = move;
				flight = nav.globe.flight(scene.sweep(move));
			}
			if (flight) {
				const progress = Math.min(1, stage === 4 ? (segment % 3000) / 2600 : segment / 2000);
				flight(progress);
				mapTransformHandler.scale.broadcast();
				mapTransformHandler.move.broadcast();
				if (progress === 1) flight = undefined;
			}
			if (time >= next) {
				next = time + 250;
				track.value = time;
				const fps = profiler.recent().stats.fps;
				write(count, Math.ceil((duration - time) / 1000) + " s" + (fps ? " · " + fmt(fps, " FPS") : ""));
			}
			frame = requestAnimationFrame(update);
		}
		function update(now: number) {
			try { advance(now); } catch (error) { failed(error); }
		}
		frame = requestAnimationFrame(update);
	} catch (error) {
		failed(error);
	}
}
