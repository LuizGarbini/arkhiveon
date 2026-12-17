// Joga um turno na mesa de teste do Map Studio, em 1440 e 390 px, e grava.
// Uso: VTT_PREVIEW_SCENARIO=studio-table pnpm preview:record
// Só usa a cena de exemplo e o armazenamento local deste navegador.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright");

const base = process.env.VTT_BASE_URL || "http://127.0.0.1:4173";
const output = path.resolve("docs/previews");

async function play(browser, mobile) {
	const size = mobile
		? { width: 390, height: 844 }
		: { width: 1440, height: 900 };
	const name = mobile ? "studio-mobile-preview" : "latest-preview";
	const context = await browser.newContext({
		viewport: size,
		isMobile: mobile,
		hasTouch: mobile,
		serviceWorkers: "block",
		recordVideo: { dir: path.join(output, "video"), size },
	});
	const page = await context.newPage();
	const errors = [];
	page.on("pageerror", (error) => errors.push(error.message));
	const button = (label, exact = true) =>
		page.getByRole("button", { name: label, exact });
	const turn = () => page.getByRole("heading", { name: /^Turno de/ }).innerText();
	try {
		await page.goto(`${base}/vtt-v2.html`);
		await button("Experimentar mesa").click();
		await button("Cripta de Salmoura").click();
		await page.locator('canvas[aria-label^="Mapa 3D"]').waitFor();
		await page.waitForTimeout(2000);
		await button("Iniciar encontro").click();
		await page.waitForTimeout(1500);

		const last = await button("Encerrar turno").boundingBox();
		assert.ok(
			last.y + last.height <= size.height,
			"As ações do turno cabem na tela",
		);

		await button("Raio arcano").click();
		await page
			.getByRole("group", { name: "Alvos do ataque" })
			.getByRole("button", { name: "Guardião da cripta" })
			.click();
		await button(/^Abrir portão/, false).click();
		await page.waitForTimeout(1600);
		await button("Confirmar ação").click();
		await page.getByText(/contra CA 13/).first().waitFor();
		await page.waitForTimeout(2500);
		await page.screenshot({ path: path.join(output, `${name}.png`) });

		await button("Encerrar turno").click();
		await page.waitForTimeout(1200);
		const before = await turn();
		await page.keyboard.press("Escape");
		await page.waitForTimeout(800);
		await button("Experimentar mesa").click();
		await page.waitForTimeout(2000);
		assert.equal(await turn(), before, "O combate continua ao reabrir a mesa");

		assert.equal(
			await page.evaluate(
				() => document.documentElement.scrollWidth - innerWidth,
			),
			0,
			"Sem sobra lateral",
		);
		assert.deepEqual(errors, [], "Sem exceções no navegador");
	} finally {
		const video = page.video();
		await context.close();
		await video.saveAs(path.join(output, `${name}.webm`));
		await video.delete();
	}
	console.log(`PASS: turno completo em ${size.width} px`);
}

async function main() {
	await fs.mkdir(output, { recursive: true });
	const browser = await chromium.launch({ channel: "chromium" });
	try {
		await play(browser, false);
		await play(browser, true);
	} finally {
		await browser.close();
	}
}
main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
