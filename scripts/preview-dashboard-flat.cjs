/**
 * Cenário `dashboard-flat` do `pnpm preview:record`.
 * App real + auth de preview + Supabase interceptado (nenhuma conta real).
 * Percorre a dashboard e as listas (Missões, NPCs, Itens, Locais, Lore) com
 * dados de demonstração, em desktop e em 390 px.
 *
 *   VTT_PREVIEW_SCENARIO=dashboard-flat pnpm preview:record
 */
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { startPreviewRecorder } = require("./vtt-preview-recorder.cjs");

const OUTPUT = path.resolve(
	process.env.DASHBOARD_FLAT_OUT || "docs/previews/dashboard-flat",
);
const BASE = process.env.VTT_BASE_URL || "http://127.0.0.1:4173";
const CAMPAIGN = "demo-tabletop";

function seed(campaignId) {
	const now = Date.now();
	const store = window.__rpg_store__;
	const worldId = store.getState().campaigns[0]?.worldId || "world-1";
	const world = (o) => ({
		worldId,
		publicationScope: "restricted",
		campaignIds: [campaignId],
		visibility: "public",
		createdAt: now,
		...o,
	});
	store.setState((s) => ({
		remoteLoadedCampaignId: campaignId,
		isLoadingRemote: false,
		campaigns: s.campaigns.map((c) => ({
			...c,
			worldId,
			system: "dnd5e",
			description:
				"Uma crônica sombria onde relíquias arcanas despertam nas profundezas de Valência.",
		})),
		sessions: [
			{
				id: "s1",
				number: 12,
				title: "O ritual no observatório",
				date: "12/12/2026",
				inGameDate: "3º dia do Degelo",
				duration: "4h",
				summary:
					"O grupo conteve a invocação no topo da torre, mas o cultista escapou pela fenda levando o fragmento da forja.",
				cliffhanger: "O sino da torre começou a tocar sozinho.",
				locationsVisited: "Observatório de Vael",
				npcsPresent: "Irmã Morwen, Kael",
				createdAt: now,
			},
		],
		quests: [
			{
				id: "q1",
				title: "Recuperar o fragmento da forja",
				status: "active",
				category: "main",
				description:
					"O cultista fugiu com o segundo fragmento. Siga a trilha até as Minas de Durn.",
				giverNpcName: "Irmã Morwen",
				locationName: "Minas de Durn",
				reward: "500 po",
				notes: "Bran conhece um atalho.",
				createdAt: now,
			},
			{
				id: "q2",
				title: "A dívida do ferreiro",
				status: "active",
				category: "side",
				description: "Bran precisa de minério de luar para pagar o agiota.",
				giverNpcName: "Bran",
				locationName: "Vila Cinzenta",
				reward: "Espada +1",
				createdAt: now,
			},
			{
				id: "q3",
				title: "Mapear o pântano",
				status: "completed",
				category: "side",
				createdAt: now,
			},
		],
		characters: [
			{ id: "c1", characterName: "Lyra Ventobravo", class: "Ladina", race: "Meio-elfa", level: 5, health: 9, healthMax: 34, armorClass: 15, playerName: "Ana" },
			{ id: "c2", characterName: "Thorin Martelo", class: "Guerreiro", race: "Anão", level: 5, health: 48, healthMax: 52, armorClass: 18, playerName: "Bruno" },
			{ id: "c3", characterName: "Sefá", class: "Clériga", race: "Humana", level: 5, health: 30, healthMax: 38, armorClass: 16, playerName: "Carla" },
		],
		npcs: [
			world({ id: "n1", name: "Irmã Morwen", role: "Sacerdotisa", race: "Humana", importance: "major", disposition: "friendly", location: "Vael", faction: "Ordem da Forja", description: "Guarda os segredos da forja.", isAlive: true }),
			world({ id: "n2", name: "O Cinzento", role: "Líder cultista", race: "Tiefling", importance: "boss", disposition: "hostile", location: "Desconhecido", kind: "monster", cr: "9", isAlive: true }),
			world({ id: "n3", name: "Bran", role: "Ferreiro", race: "Anão", importance: "supporting", disposition: "neutral", location: "Vila Cinzenta", isAlive: true }),
		],
		items: [
			world({ id: "i1", name: "Fragmento da Forja", type: "Artefato", rarity: "artefato", requiresAttunement: true, attunedTo: "Sefá", description: "Pulsa com calor antigo." }),
			world({ id: "i2", name: "Espada de luar", type: "Arma", rarity: "raro", equipped: true, owner: "Thorin" }),
		],
		locations: [
			world({ id: "l1", name: "Observatório de Vael", type: "Ruína", dangerLevel: "alto", region: "Montanhas", climate: "Frio", description: "Torre em ruínas acima das nuvens." }),
			world({ id: "l2", name: "Vila Cinzenta", type: "Vila", dangerLevel: "seguro", region: "Vale", population: "400" }),
		],
		lores: [
			world({ id: "lo1", title: "A Forja dos Deuses", category: "Mito", importance: "major", content: "Onde os deuses foram feitos, e onde podem ser desfeitos.", tags: "forja, deuses" }),
			world({ id: "lo2", title: "O Degelo", category: "História", importance: "supporting", content: "O fim do inverno eterno." }),
		],
		factions: [
			world({ id: "f1", name: "Ordem da Forja", kind: "guild_order", leader: "Irmã Morwen", seat: "Vael", alignment: "Leal e Bom", influence: "Regional", goals: "", description: "Guardiões do fogo antigo.", imageUrl: "" }),
			world({ id: "f2", name: "Culto do Cinzento", kind: "cult_society", leader: "O Cinzento", seat: "", alignment: "Caótico e Mau", influence: "", goals: "Desfazer os deuses.", description: "", imageUrl: "" }),
		],
		activityLog: [
			{ id: "a1", action: "update", entityKind: "session", entityName: "O ritual no observatório", actorName: "Mestre", timestamp: now - 3600e3 },
			{ id: "a2", action: "create", entityKind: "npc", entityName: "O Cinzento", actorName: "Mestre", timestamp: now - 7200e3 },
		],
		isLoadingActivity: false,
		activityLoadError: null,
	}));
}

async function open(page, route) {
	// Navegação no cliente: o estado semeado na store continua valendo.
	await page.evaluate((to) => {
		window.history.pushState({}, "", to);
		window.dispatchEvent(new PopStateEvent("popstate"));
	}, route);
	await page.waitForURL(`**${route}`);
	await page.waitForTimeout(900);
}

async function assertNoOverflow(page, where) {
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth > window.innerWidth,
	);
	assert.equal(overflow, false, `${where}: sem rolagem horizontal`);
}

async function main() {
	fs.mkdirSync(OUTPUT, { recursive: true });
	const browser = await chromium.launch({ headless: true });
	const context = await browser.newContext({
		viewport: { width: 1440, height: 900 },
		colorScheme: "dark",
	});
	await context.routeWebSocket("**/realtime/v1/**", (route) => route.close());
	await context.route("**/rest/v1/**", (route) =>
		route.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
	);
	await context.addInitScript((campaignId) => {
		localStorage.setItem("arkhiveon_preview_auth", "true");
		localStorage.setItem(
			"rpg-notes-storage",
			JSON.stringify({
				state: {
					campaigns: [
						{
							id: campaignId,
							name: "A Forja dos Deuses",
							ownerId: "preview-gm-user",
							myRole: "owner",
							system: "dnd5e",
						},
					],
					activeCampaignId: campaignId,
					hasLoadedCampaigns: true,
					campaignLoadStatus: "ready",
				},
				version: 0,
			}),
		);
	}, CAMPAIGN);
	const page = await context.newPage();
	const errors = [];
	page.on("pageerror", (error) => errors.push(error.message));
	let recording;
	try {
		await page.goto(`${BASE}/dashboard`);
		await page.waitForFunction(() => Boolean(window.__rpg_store__));
		await page.waitForTimeout(2500);
		await page.evaluate(seed, CAMPAIGN);
		await page.getByRole("heading", { name: "Missões em Andamento" }).waitFor();

		recording = await startPreviewRecorder(
			page,
			path.join(OUTPUT, "dashboard-flat.webm"),
			"Dashboard: painéis estilo Blitz e cor de impacto",
		);
		await recording.chapter("Dashboard: painéis estilo Blitz e cor de impacto", 3500);
		await assertNoOverflow(page, "dashboard 1440");
		await page.screenshot({ path: path.join(OUTPUT, "dashboard.png") });
		// O app rola dentro de um contêiner, não na janela: desce nele.
		const scrollShell = (y) =>
			page.evaluate((top) => {
				for (const el of document.querySelectorAll("*")) {
					const s = getComputedStyle(el);
					if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 10) {
						el.scrollTop = top;
					}
				}
			}, y);
		await scrollShell(820);
		await page.waitForTimeout(400);
		await page.screenshot({ path: path.join(OUTPUT, "dashboard-baixo.png") });
		await scrollShell(0);
		await page.mouse.wheel(0, 700);
		await recording.chapter("Dashboard: listas em linhas, sem selos coloridos", 3000);
		await page.mouse.wheel(0, -700);



		await open(page, "/quests");
		await page.getByRole("heading", { name: "Recuperar o fragmento da forja" }).waitFor();
		await recording.chapter("Missões: lista com divisores e resumo em uma linha", 3500);
		await page.screenshot({ path: path.join(OUTPUT, "missoes.png") });

		const steps = [
			["/npcs", "Irmã Morwen", "NPCs: selos viraram texto", "npcs.png"],
			["/items", "Fragmento da Forja", "Itens: sem borda nem brilho por raridade", "itens.png"],
			["/locations", "Observatório de Vael", "Locais: mini-caixas sem fundo", "locais.png"],
			["/lore", "A Forja dos Deuses", "Lore: mesma linguagem", "lore.png"],
			["/characters", "Lyra Ventobravo", "Personagens: card Blitz com retrato", "personagens.png"],
			["/factions", "Ordem da Forja", "Facções: card Blitz", "faccoes.png"],
			["/sessions", "O ritual no observatório", "Sessões: painel só no hover", "sessoes.png"],
		];
		for (const [route, heading, caption, file] of steps) {
			await open(page, route);
			await page.getByRole("heading", { name: heading }).waitFor();
			await assertNoOverflow(page, `${route} 1440`);
			await recording.chapter(caption, 3000);
			await page.screenshot({ path: path.join(OUTPUT, file) });
		}

		await open(page, "/dashboard");
		await page.setViewportSize({ width: 390, height: 844 });
		await page.waitForTimeout(600);
		assert.equal(await page.evaluate(() => window.innerWidth), 390, "a página está em 390 px");
		await assertNoOverflow(page, "dashboard 390");
		await page.screenshot({ path: path.join(OUTPUT, "dashboard-390.png") });
		for (const [i, y] of [760, 1520, 2280, 3040, 3800].entries()) {
			await scrollShell(y);
			await page.waitForTimeout(300);
			await page.screenshot({
				path: path.join(OUTPUT, `dashboard-390-${i + 2}.png`),
			});
		}
		await scrollShell(0);
		await open(page, "/quests");
		await assertNoOverflow(page, "missões 390");
		await page.screenshot({ path: path.join(OUTPUT, "missoes-390.png") });
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.waitForTimeout(400);

		// Fica por último: recolher a barra antes das capturas em 390 px fazia a
		// página continuar com 1440 px de largura e o print sair cortado.
		await open(page, "/dashboard");
		await scrollShell(0);
		await page.waitForTimeout(300);
		await page.getByRole("button", { name: "Recolher menu lateral" }).click();
		await page.waitForTimeout(500);
		await page.screenshot({ path: path.join(OUTPUT, "sidebar-recolhida.png") });
		await page.getByRole("button", { name: "Expandir menu lateral" }).click();
		await page.waitForTimeout(500);

		await recording.stop();
		recording = null;
		assert.deepEqual(errors, [], "sem erros de página");
		console.log(`PASS: dashboard e listas gravadas em ${OUTPUT}`);
	} finally {
		await recording?.stop().catch(() => {});
		await browser.close();
	}
}

main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
