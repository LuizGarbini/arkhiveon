// Prévia do resultado sobre a peça (salvaguarda, dano, cura e ataque), em 2D e 3D,
// como mestre e como jogador, com REST e Realtime de mentira. Nada sai da máquina.
// Uso: VTT_BASE_URL=http://127.0.0.1:5321 node scripts/preview-resultado-alvo.cjs [pasta] [filtro]
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const { installFakeRealtime } = require("./fake-realtime.cjs");

// O Vite observa a pasta do projeto: gravar durante o roteiro recarregaria a tela.
const images = [];
const base = process.env.VTT_BASE_URL || "http://127.0.0.1:5321";
const folder = process.argv[2] || "depois";
const only = process.argv[3] || "";
const output = path.resolve("docs/previews/resultado-alvo", folder);
const GRID = 70;
const SESSION = "11111111-1111-4111-8111-111111111111";
const USER = "preview-gm-user";
const AREA = [
	["g1", "Goblin 1", 8, 5, 4, 7],
	["g2", "Goblin 2", 9, 5, 17, 7],
	["g3", "Goblin 3", 10, 5, 9, 7],
	["g4", "Goblin 4", 8, 6, 15, 12],
	["g5", "Goblin 5", 9, 6, 6, 7],
	["orc", "Orc", 10, 6, 12, 30],
	["lia", "Lia", 9, 7, 18, 24],
];
const tokenRows = AREA.map(([id, name, cx, cy, , hp]) => ({
	id,
	scene_id: "s1",
	name,
	layer: "token",
	x: (cx + 0.5) * GRID,
	y: (cy + 0.5) * GRID,
	size_cells: 1,
	rotation: 0,
	elevation: 0,
	conditions: [],
	auras: [],
	vision_range: 6,
	is_locked: false,
	is_hidden: false,
	controlled_by: id === "lia" ? [USER] : [],
	hp_current: hp,
	hp_max: hp,
	temp_hp: 0,
}));

function floor() {
	let tiles = "";
	for (let x = 0; x < 20; x++)
		for (let y = 0; y < 13; y++) {
			const tone = 62 + ((x * 7 + y * 13) % 5) * 5;
			tiles += `<rect x="${x * GRID}" y="${y * GRID}" width="69" height="69" fill="rgb(${tone + 8},${tone + 2},${tone - 6})"/>`;
		}
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="910">${tiles}</svg>`;
	return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}
const baseScene = { id: "s1", campaign_id: "demo", name: "Salão", map_image_url: floor(), map_scale: 1, grid_type: "square", grid_size: GRID, grid_offset_x: 0, grid_offset_y: 0, grid_color: "#ffffff", grid_opacity: 0.2, grid_scale_distance: 1.5, grid_scale_unit: "m", width: 1400, height: 910, fog_exploration: false, light_level: "bright", is_active: true, order_index: 0 };

async function open(browser, { player = false, mobile = false, view3D = false, reduced = false, fogged = false }) {
	const context = await browser.newContext({
		viewport: mobile ? { width: 375, height: 760 } : { width: 1280, height: 800 },
		deviceScaleFactor: 2,
		reducedMotion: reduced ? "reduce" : "no-preference",
		serviceWorkers: "block",
	});
	const rt = await installFakeRealtime(context);
	const sceneRow = { ...baseScene, fog_enabled: fogged };
	const rows = AREA.map(([id, , , , total], i) => ({
		id: `r-${id}`,
		batch_id: "b1",
		scene_id: "s1",
		token_id: id,
		requested_by: USER,
		ability: "dexterity",
		dc: 14,
		label: "Bola de fogo",
		roll_id: null,
		total: null,
		answer: total,
		cancelled: false,
		created_at: new Date(Date.now() - 1000 + i).toISOString(),
		damage_applied: null,
		concentration_damage: null,
		physical: false,
	}));
	// A policy só devolve ao jogador as peças que ele controla.
	const visible = () => rows.filter((row) => !player || row.token_id === "lia").map(({ answer: _, ...row }) => row);
	const push = (row) => {
		const shown = visible().find(({ id }) => id === row.id);
		if (shown) rt.pushChange("vtt_save_requests", { type: "UPDATE", record: shown });
	};
	await context.route("**/rest/v1/**", async (route) => {
		const url = new URL(route.request().url());
		const single = (route.request().headers().accept || "").includes("pgrst.object");
		const json = (body) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
		if (url.pathname.endsWith("/rpc/answer_vtt_physical_save")) {
			const body = JSON.parse(route.request().postData() || "{}");
			const row = rows.find(({ id }) => id === body.p_request_id);
			row.total = body.p_total;
			row.physical = true;
			setTimeout(() => push(row), 60);
			return json({ total: row.total, roll_id: null, physical: true });
		}
		if (url.pathname.includes("/rpc/")) return json(null);
		if (url.pathname.endsWith("/campaigns")) return json(single ? { current_feed_session_id: SESSION } : []);
		if (url.pathname.endsWith("/vtt_feed_sessions")) return json([{ id: SESSION, started_at: new Date(Date.now() - 60000).toISOString() }]);
		if (url.pathname.endsWith("/vtt_scenes")) return json(single ? sceneRow : [sceneRow]);
		if (url.pathname.endsWith("/vtt_tokens")) return json(tokenRows);
		if (url.pathname.endsWith("/vtt_save_requests")) return json(visible());
		return json(single ? null : []);
	});
	await context.addInitScript((player) => {
		localStorage.setItem("arkhiveon_preview_auth", "true");
		localStorage.setItem(
			"rpg-notes-storage",
			JSON.stringify({
				state: {
					campaigns: [{ id: "demo", name: "Demonstração", ownerId: player ? "outra-pessoa" : "preview-gm-user", myRole: player ? "viewer" : "owner", system: "dnd5e" }],
					activeCampaignId: "demo",
					hasLoadedCampaigns: true,
					campaignLoadStatus: "ready",
					characters: [],
					npcs: [],
				},
				version: 0,
			}),
		);
	}, player);
	const page = await context.newPage();
	const errors = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.goto(`${base}/campaigns/demo/vtt`, { waitUntil: "domcontentloaded", timeout: 90000 });
	await page.waitForFunction(() => window.__vtt_store__, null, { timeout: 60000 });
	await page.waitForTimeout(1500);
	const scale = mobile ? 0.9 : 1;
	await page.evaluate((player) => window.__vtt_store__.getState().setIsGM(!player), player);
	await page.waitForFunction(() => window.__vtt_store__.getState().tokens.length, null, { timeout: 15000 });
	await page.waitForTimeout(1200);
	await page.evaluate(
		({ fogged, scale, width, height }) => {
			const s = window.__vtt_store__.getState();
			window.__vtt_store__.setState({ wallsStatus: "ready", fogLoadStatus: "ready", fogPaths: fogged ? [{ id: "sala", mode: "reveal", type: "rect", x: 490, y: 350, width: 210, height: 70 }, { id: "lia", mode: "reveal", type: "rect", x: 560, y: 490, width: 140, height: 70 }] : [] });
			s.setViewport({ x: width / 2 - 665 * scale, y: height / 2 - 470 * scale, scale });
		},
		{ fogged, scale, width: mobile ? 375 : 1280, height: mobile ? 760 : 700 },
	);
	await page.waitForTimeout(900);
	if (view3D) {
		await page.evaluate(() => {
			const button = [...document.querySelectorAll("button")].find((b) => /3D/.test(`${b.textContent}${b.getAttribute("aria-label")}`));
			button?.click();
		});
		await page.locator('canvas[aria-label^="Mapa 3D"]').waitFor({ timeout: 30000 });
		await page.waitForTimeout(3500);
	}
	const answer = (ids) => {
		for (const row of rows)
			if (ids.includes(row.token_id)) {
				row.total = row.answer;
				push(row);
			}
	};
	return {
		page,
		rt,
		rows,
		errors,
		push,
		answer,
		hurt: (amounts) =>
			page.evaluate((amounts) => {
				window.__vtt_store__.setState((s) => ({ tokens: s.tokens.map((t) => (t.id in amounts ? { ...t, hpCurrent: Math.max(0, t.hpCurrent + amounts[t.id]) } : t)) }));
			}, amounts),
		attack: (targetId, outcome) => page.evaluate(([targetId, outcome]) => window.__vtt_store__.getState().showAttackFeedback("s1", { attackerId: "lia", targetId, outcome }), [targetId, outcome]),
		labels: () => page.evaluate(() => [...document.querySelectorAll("[data-vtt-vitals] > div, [data-vtt-outcomes] > div")].filter((e) => !e.hidden).map((e) => e.textContent)),
		live: () => page.evaluate(() => document.querySelector("[data-vtt-outcome-live]")?.textContent ?? null),
		shot: async (name) => {
			images.push([name, await page.screenshot()]);
			console.log("  imagem:", name);
		},
		close: () => context.close(),
	};
}

const all = AREA.map(([id]) => id);
const damage = { g1: -28, g2: -14, g3: -28, g4: -14, g5: -28, orc: -28, lia: -14 };

async function area(table, name) {
	const { page, rows, answer, hurt, shot, labels, live, push } = table;
	answer(all);
	await page.waitForTimeout(450);
	await shot(`${name}-1-salvaguardas`);
	const saves = await labels();
	await page.waitForTimeout(500);
	const spoken = await live();
	await page.waitForTimeout(2300);
	for (const row of rows) {
		row.damage_applied = -damage[row.token_id];
		push(row);
	}
	await hurt(damage);
	await page.waitForTimeout(450);
	await shot(`${name}-2-dano-da-area`);
	const hits = await labels();
	await page.waitForTimeout(2600);
	const after = await labels();
	console.log(name, { saves, spoken, hits, after });
	return { saves, spoken, hits, after };
}

async function main() {
	fs.mkdirSync(output, { recursive: true });
	const browser = await chromium.launch({ channel: "chromium", args: ["--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist"] });
	const before = folder === "antes";
	const runs = [];
	for (const view3D of [false, true])
		for (const player of [false, true])
			for (const mobile of [false, true]) runs.push({ view3D, player, mobile });
	try {
		for (const options of runs) {
			const name = `${options.view3D ? "3d" : "2d"}-${options.player ? "jogador" : "mestre"}-${options.mobile ? "375" : "1280"}`;
			if (only && !name.includes(only)) continue;
			const table = await open(browser, options);
			const result = await area(table, name);
			if (!before) {
				assert.equal(result.saves.length, options.player ? 1 : 7, "quem vê cada salvaguarda");
				assert.equal(result.after.length, 0, "o aviso some");
			}
			await table.attack("g2", "critical");
			await table.page.waitForTimeout(options.view3D ? 900 : 350);
			await table.shot(`${name}-3-ataque-critico`);
			await table.hurt({ g2: 5 });
			await table.page.waitForTimeout(350);
			await table.shot(`${name}-4-cura`);
			await table.page.waitForTimeout(2200);
			await table.attack("orc", "miss");
			await table.page.waitForTimeout(options.view3D ? 900 : 350);
			await table.shot(`${name}-5-ataque-errou`);
			assert.deepEqual(table.errors, []);
			await table.close();
		}
		if (!only || only === "longe")
			for (const view3D of [false, true]) {
				const table = await open(browser, { view3D, mobile: true });
				if (view3D) for (let i = 0; i < 5; i++) await table.page.getByRole("button", { name: "Diminuir zoom 3D" }).click();
				else await table.page.evaluate(() => window.__vtt_store__.getState().setViewport({ x: 187 - 665 * 0.4, y: 380 - 470 * 0.4, scale: 0.4 }));
				await table.page.waitForTimeout(900);
				await area(table, `${view3D ? "3d" : "2d"}-longe-375`);
				await table.close();
			}
		if (!before && (!only || only === "nevoa"))
			for (const view3D of [false, true]) {
				// O jogador controla todas as peças, mas só duas áreas estão reveladas.
				const table = await open(browser, { view3D, player: true, fogged: true });
				await table.page.evaluate((ids) => window.__vtt_store__.getState().showTokenOutcomes("s1", ids.map((tokenId) => ({ id: tokenId, tokenId, verdict: "failed" }))), all);
				await table.page.waitForTimeout(450);
				const name = `${view3D ? "3d" : "2d"}-nevoa`;
				await table.shot(name);
				console.log(name, await table.labels());
				await table.page.waitForTimeout(400);
				console.log(await table.live());
				await table.close();
			}
		if (!before && (!only || only === "painel")) {
			// Pela interface: o mestre informa o dado físico no cartão.
			const table = await open(browser, {});
			const card = table.page.locator("[data-vtt-saves] li").first();
			const who = await card.locator("p").first().innerText();
			await card.getByRole("button", { name: "Dado físico" }).click();
			await card.getByLabel("Total com bônus").fill("8");
			await card.getByRole("button", { name: "Confirmar total" }).click();
			await table.page.waitForTimeout(450);
			await table.shot("2d-resposta-pelo-painel");
			console.log("painel", who, await table.labels(), "fala:", await table.live());
			assert.deepEqual(await table.labels(), ["Falhou"]);
			await table.page.waitForTimeout(2500);
			// Reconexão: a releitura traz outra resposta já pronta, sem evento.
			table.rows[1].total = 17;
			await table.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
			await table.page.waitForTimeout(900);
			assert.deepEqual(await table.labels(), [], "histórico não dispara aviso");
			await table.close();
		}
		if (!before && (!only || only === "reduzido")) {
			const table = await open(browser, { reduced: true });
			await area(table, "2d-movimento-reduzido");
			assert.equal(await table.page.evaluate(() => document.getAnimations().filter((a) => a.effect?.target?.closest?.("[data-vtt-vitals]")).length), 0);
			await table.close();
		}
	} finally {
		await browser.close();
		for (const [name, image] of images) fs.writeFileSync(path.join(output, `${name}.png`), image);
	}
}

main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
