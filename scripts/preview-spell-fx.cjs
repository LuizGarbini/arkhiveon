// Folhas de quadros das magias: 3D, planta e as duas em tons de cinza.
// Uso, com o servidor de desenvolvimento de pé:
//   VTT_BASE_URL=http://127.0.0.1:5331 node scripts/preview-spell-fx.cjs [ids...]
// Opções: FX_TAG=antes (pasta), FX_LIGHT=1 (piso claro), FX_REDUCED=1,
// FX_ONE=1 (um alvo só), FX_MEASURE=1 (clarões e custo, sem imagem).
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright");

const base = process.env.VTT_BASE_URL || "http://127.0.0.1:3000";
const output = path.resolve("docs/previews/magias-2", process.env.FX_TAG || "");
const options = {
	light: process.env.FX_LIGHT === "1",
	reduced: process.env.FX_REDUCED === "1",
	targets: process.env.FX_ONE === "1" ? 1 : 3,
	tone: process.env.FX_TONE || "arcane",
	measure: process.env.FX_MEASURE === "1",
	times: process.env.FX_TIMES
		? process.env.FX_TIMES.split(",").map(Number)
		: null,
};

/** Roda dentro da página, com os mesmos módulos que a mesa usa. */
async function shoot({ ids, options }) {
	const scenes = await import("/src/components/spell-fx/gallery-scenes.ts");
	const stage = await import("/src/components/spell-fx/gallery-stage.ts");
	const { fxDuration, drawSpellFx } = await import(
		"/src/lib/vtt/spell-fx/registry.ts"
	);
	const { createPlanPen } = await import("/src/lib/vtt/spell-fx/plan-pen.ts");
	const W = 400;
	const H = 250;
	const canvas = () => {
		const el = document.createElement("canvas");
		el.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${H}px;z-index:99`;
		document.body.append(el);
		return el;
	};
	const board = canvas();
	const plan = canvas();
	const list = scenes.GALLERY_ENTRIES.filter(
		(entry) => !ids.length || ids.includes(entry.id),
	);
	const shot = { light: options.light, reduced: options.reduced };
	const use = (entry) => {
		shot.fx = entry.fx;
		shot.scene = scenes.sceneFor(entry.id, options.targets, 3, options.tone);
	};
	use(list[0]);
	shot.at = 0;
	const mounted = stage.mountGalleryStage(board, plan, () => shot, () => {});
	// Registrado depois do palco: roda no mesmo quadro, com o WebGL ainda cheio.
	const frame = (read) =>
		new Promise((done) =>
			requestAnimationFrame(() =>
				requestAnimationFrame(() => done(read())),
			),
		);
	const results = [];
	for (const entry of list) {
		use(entry);
		const total = fxDuration(entry.fx, shot.scene, options.reduced);
		if (options.measure) {
			// Uma amostra a cada 33 ms numa grade grossa: clarão é par de subida e
			// descida de 10% da luz, em pelo menos um quarto da imagem.
			const small = document.createElement("canvas");
			small.width = 40;
			small.height = 25;
			const pencil = small.getContext("2d", { willReadFrequently: true });
			const series = [];
			for (let time = 0; time <= total; time += 33) {
				shot.at = time;
				series.push(
					await frame(() => {
						pencil.drawImage(board, 0, 0, 40, 25);
						const { data } = pencil.getImageData(0, 0, 40, 25);
						return Array.from({ length: 1000 }, (_, i) => {
							const channel = (k) => (data[i * 4 + k] / 255) ** 2.2;
							return (
								0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2)
							);
						});
					}),
				);
			}
			// Por célula: instantes em que a luz vira de subida para descida.
			const peaks = new Float64Array(series.length);
			for (let i = 0; i < 1000; i++) {
				let low = series[0][i];
				let high = low;
				let rising = false;
				let top = 0;
				for (let t = 1; t < series.length; t++) {
					const value = series[t][i];
					if (rising) {
						if (value > high) {
							high = value;
							top = t;
						} else if (high - value >= 0.1) {
							peaks[top]++;
							rising = false;
							low = value;
						}
					} else if (value < low) low = value;
					else if (value - low >= 0.1) {
						rising = true;
						high = value;
						top = t;
					}
				}
			}
			let flashes = 0;
			let area = 0;
			for (let t = 0; t < peaks.length; t++) {
				let cells = 0;
				let local = 0;
				for (let k = t; k < Math.min(peaks.length, t + 30); k++) {
					cells += peaks[k];
					if (peaks[k] >= 250) local++;
				}
				flashes = Math.max(flashes, local);
				area = Math.max(area, cells / 1000);
			}
			// Custo da planta no tamanho máximo que a mesa usa.
			const sheet = document.createElement("canvas");
			sheet.width = 900;
			sheet.height = 900;
			const context = sheet.getContext("2d");
			const pen = createPlanPen(context, 72, 430, 430);
			const cost = [];
			for (let time = 0; time < total; time += 50) {
				const from = performance.now();
				drawSpellFx(pen, entry.fx, shot.scene, time, options.reduced);
				context.getImageData(0, 0, 1, 1);
				cost.push(performance.now() - from);
				context.globalCompositeOperation = "source-over";
				context.clearRect(0, 0, 900, 900);
			}
			cost.sort((a, b) => a - b);
			results.push({
				id: entry.id,
				ms: Math.round(total),
				clarões: flashes,
				"células por s": Number(area.toFixed(2)),
				"2D mediana ms": Number(cost[cost.length >> 1].toFixed(2)),
				"2D p95 ms": Number(cost[Math.floor(cost.length * 0.95)].toFixed(2)),
			});
			continue;
		}
		const still = entry.fx.still(shot.scene);
		const times = options.reduced
			? [0.1, 0.3, 0.5, 0.8].map((k) => k * total)
			: (options.times ??
				[0.05, 0.14, 0.24, 0.36, 0.5, 0.65, 0.8, 0.92].map((k) => k * total));
		// Quatro instantes por faixa, em cor; embaixo, todos em cinza e menores.
		const label = 22;
		const columns = 4;
		const bands = Math.ceil(times.length / columns);
		const band = label + (H + 2) * 2;
		const tiny = (W * columns) / times.length;
		const sheet = document.createElement("canvas");
		sheet.width = W * columns;
		sheet.height = band * bands + 4 + tiny * (H / W) * 2;
		const context = sheet.getContext("2d");
		context.fillStyle = "#000";
		context.fillRect(0, 0, sheet.width, sheet.height);
		context.font = "15px sans-serif";
		for (const [i, time] of times.entries()) {
			shot.at = time;
			const x = (i % columns) * W;
			const y = Math.floor(i / columns) * band;
			await frame(() => {
				for (const [row, source] of [board, plan].entries()) {
					context.filter = "none";
					context.drawImage(source, x, y + label + row * (H + 2), W - 2, H);
					context.filter = "grayscale(1)";
					const high = tiny * (H / W);
					context.drawImage(
						source,
						i * tiny,
						band * bands + 4 + row * high,
						tiny - 2,
						high - 2,
					);
				}
				context.filter = "none";
			});
			context.fillStyle = "#fff";
			context.fillText(
				`${i ? "" : `${entry.id} (parado em ${Math.round(still)})  `}${Math.round(time)} ms`,
				x + 6,
				y + 16,
			);
		}
		results.push({ id: entry.id, png: sheet.toDataURL("image/png") });
	}
	mounted.dispose();
	board.remove();
	plan.remove();
	return results;
}

(async () => {
	const browser = await chromium.launch({
		args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
	});
	try {
		const page = await browser.newPage({
			viewport: { width: 900, height: 700 },
			deviceScaleFactor: 1,
		});
		page.on("pageerror", (error) => console.error("erro:", error.message));
		// Página vazia na mesma origem: nada do app, nem do login, atrapalha.
		await page.route("**/__folhas", (route) =>
			route.fulfill({ contentType: "text/html", body: "<!doctype html>" }),
		);
		await page.goto(`${base}/__folhas`);
		await fs.mkdir(output, { recursive: true });
		const results = await page.evaluate(shoot, {
			ids: process.argv.slice(2),
			options,
		});
		if (options.measure) {
			console.table(results);
			return;
		}
		for (const { id, png } of results) {
			const file = path.join(output, `${id}.png`);
			await fs.writeFile(file, Buffer.from(png.split(",")[1], "base64"));
			console.log(file);
		}
	} finally {
		await browser.close();
	}
})();
