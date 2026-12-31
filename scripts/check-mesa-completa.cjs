// Sessão de jogo de ponta a ponta, com banco de verdade: um mestre (computador) e três
// jogadores (dois no celular) na mesma mesa de D&D 5e. Confere o que os testes unitários
// não enxergam: o que cada um vê, ao mesmo tempo, e o que o banco deixa cada um fazer.
//  - cadastro, Mundo, primeira campanha, convite por e-mail e entrada pelo link;
//  - heróis prontos, "Quem joga" e peças no mapa: os quatro veem as mesmas peças;
//  - rolagens simultâneas: histórico idêntico nos quatro, sem perder nem duplicar;
//  - rolagem secreta e sussurro: só o destinatário recebe, na tela e direto na API;
//  - jogador não altera ficha alheia, papéis, campanha, cena, rolagens nem iniciativa;
//  - iniciativa, início do combate e fim de turno pelo jogador da vez;
//  - mestre e jogadora mexendo nos PV da mesma ficha ao mesmo tempo: a conta fecha;
//  - 0 PV abre os testes contra a morte para a jogadora.
//
// Precisa de um Supabase LOCAL com as migrações aplicadas (cria contas e dados de teste):
//   supabase start
//   E2E_SUPABASE_URL=http://127.0.0.1:54321 E2E_SUPABASE_KEY=<chave publicável local> pnpm check:mesa-completa
// Recusa qualquer endereço que não seja local. Sai com código 1 se alguma regra quebrar.
const { chromium } = require("playwright");
const { randomBytes } = require("node:crypto");

const API = (process.env.E2E_SUPABASE_URL || "").replace(/\/$/, "");
const KEY = process.env.E2E_SUPABASE_KEY || "";
const PORT = Number(process.env.E2E_PORT || 3137);
const SLOW = Number(process.env.E2E_SLOW || 1);
const LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;

const results = [];
let stage = "preparação";
/** Telas abertas, para dizer o que cada um via quando o roteiro parou. */
const screens = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms * SLOW));
function check(name, ok, detail = "") {
	results.push({ name, ok: Boolean(ok), detail });
	console.log(`${ok ? "  ok  " : " FALHA"} ${name}${detail ? ` — ${detail}` : ""}`);
}
async function until(read, accept, { timeout = 30000, every = 400 } = {}) {
	const end = Date.now() + timeout * SLOW;
	let value = await read();
	while (!accept(value) && Date.now() < end) {
		await wait(every);
		value = await read();
	}
	return value;
}

async function main() {
	if (!LOCAL.test(API) || !KEY) {
		console.error(
			"Defina E2E_SUPABASE_URL (endereço local, ex.: http://127.0.0.1:54321) e E2E_SUPABASE_KEY.\nEste roteiro cria contas e dados: só roda contra um Supabase local.",
		);
		process.exit(2);
	}
	process.env.VITE_SUPABASE_URL = API;
	process.env.VITE_SUPABASE_KEY = KEY;
	const { createServer } = await import("vite");
	const server = await createServer({
		configLoader: "runner",
		mode: "test",
		server: { host: "127.0.0.1", port: PORT, strictPort: true },
	});
	await server.listen();
	const BASE = `http://127.0.0.1:${PORT}`;
	const browser = await chromium.launch({ headless: true });
	const run = randomBytes(4).toString("hex");
	const password = randomBytes(12).toString("base64url");
	const pageErrors = [];

	async function person(name, viewport, mobile) {
		const context = await browser.newContext({
			viewport,
			locale: "pt-BR",
			reducedMotion: "reduce",
			...(mobile ? { hasTouch: true, isMobile: true } : {}),
		});
		const page = await context.newPage();
		page.setDefaultTimeout(30000 * SLOW);
		page.on("pageerror", (e) => pageErrors.push(`${name}: ${e.message.slice(0, 200)}`));
		screens.push({ name, page });
		const email = `${name.toLowerCase()}-${run}@teste.local`;
		return { name, page, email, userId: "" };
	}
	const gm = await person("Mestre", { width: 1440, height: 900 }, false);
	const ana = await person("Ana", { width: 390, height: 844 }, true);
	const bruno = await person("Bruno", { width: 390, height: 844 }, true);
	const carla = await person("Carla", { width: 1280, height: 800 }, false);
	const players = [ana, bruno, carla];
	const everyone = [gm, ...players];

	const rest = (who, path, { method = "GET", body } = {}) =>
		who.page.evaluate(
			async ({ api, key, path, method, body }) => {
				const stored = Object.keys(localStorage).find((k) => /auth-token$/.test(k));
				const token = JSON.parse(localStorage.getItem(stored)).access_token;
				const response = await fetch(`${api}/rest/v1/${path}`, {
					method,
					headers: {
						Authorization: `Bearer ${token}`,
						apikey: key,
						"Content-Type": "application/json",
						Prefer: "return=representation",
					},
					body: body ? JSON.stringify(body) : undefined,
				});
				let rows = null;
				try {
					rows = await response.json();
				} catch {}
				return { status: response.status, rows };
			},
			{ api: API, key: KEY, path, method, body },
		);
	const table = (who, read) => who.page.evaluate(read);
	const rollDigest = (who) =>
		table(who, () => {
			const s = window.__roll_store__.getState();
			return s.entries
				.filter((e) => e.kind === "roll" && !e.isSecret)
				.map((e) => `${e.id}:${s.results[e.id]?.total ?? "?"}`)
				.join(",");
		});
	const heroHp = (who, hero) =>
		who.page.evaluate((prefix) => {
			const sheet = window.__rpg_store__
				.getState()
				.characters.find((c) => (c.characterName || c.name || "").startsWith(prefix));
			return sheet ? sheet.health : null;
		}, hero);

	// 1. Cadastro
	stage = "Cadastro";
	await Promise.all(
		everyone.map(async (who) => {
			const { page } = who;
			await page.goto(`${BASE}/auth`, { waitUntil: "domcontentloaded" });
			await page.getByRole("button", { name: "Criar conta" }).click();
			await page.getByRole("textbox", { name: "Nome" }).fill(`${who.name} Teste`);
			await page.getByRole("textbox", { name: "E-mail" }).fill(who.email);
			await page.getByRole("textbox", { name: "Senha", exact: true }).fill(password);
			await page.getByRole("textbox", { name: "Confirmar Senha" }).fill(password);
			await page.getByRole("button", { name: "Criar conta" }).click();
			await page.waitForURL(/\/onboarding/, { timeout: 60000 * SLOW });
			who.userId = await page.evaluate(() => {
				const stored = Object.keys(localStorage).find((k) => /auth-token$/.test(k));
				return JSON.parse(localStorage.getItem(stored)).user.id;
			});
		}),
	);
	check("os quatro criam conta e caem no onboarding", everyone.every((w) => w.userId));

	// 2. Mundo e campanha
	stage = "Mundo e campanha";
	await gm.page.getByRole("textbox", { name: "Nome do Mundo" }).fill(`Mundo ${run}`);
	await gm.page.getByRole("button", { name: "Continuar" }).click();
	await gm.page.getByRole("textbox", { name: "Nome da campanha" }).fill(`Mesa ${run}`);
	await gm.page.getByRole("button", { name: "Entrar no Arkhiveon" }).click();
	await gm.page.waitForURL(/\/dashboard/, { timeout: 60000 * SLOW });
	const campaigns = await rest(gm, "campaigns?select=id,system");
	const campaignId = campaigns.rows?.[0]?.id;
	check("o mestre cria Mundo e campanha", Boolean(campaignId), campaigns.rows?.[0]?.system);

	// 3. Convites
	stage = "Convites";
	await gm.page.getByRole("button", { name: /Convidar Jogadores/ }).click();
	const settings = gm.page.getByRole("dialog");
	for (const who of players) {
		await settings.getByRole("textbox", { name: "E-mail do convidado" }).fill(who.email);
		await settings.getByRole("button", { name: "Convidar", exact: true }).click();
		await settings.getByRole("button", { name: `Cancelar convite de ${who.email}` }).waitFor();
	}
	const link = await settings.getByRole("textbox", { name: "Link da mesa" }).inputValue();
	await settings.getByRole("button", { name: "Fechar" }).click();
	await Promise.all(
		players.map(async ({ page }) => {
			await page.goto(link, { waitUntil: "domcontentloaded" });
			await page.waitForURL(/\/dashboard/, { timeout: 60000 * SLOW });
		}),
	);
	const members = await rest(gm, `memberships?select=role&campaign_id=eq.${campaignId}`);
	check(
		"os três convidados entram pelo link como jogadores",
		members.rows?.filter((m) => m.role === "viewer").length === 3,
	);

	// 4. Jogador não cria ficha; mestre cria heróis prontos e entrega
	stage = "Jogador não cria ficha; mestre cria heróis prontos e entrega";
	await ana.page.goto(`${BASE}/sheets/new`, { waitUntil: "domcontentloaded" });
	check(
		"jogador vê que a ficha é criada pelo mestre",
		await ana.page
			.getByRole("heading", { name: "Peça sua ficha ao mestre" })
			.waitFor()
			.then(() => true, () => false),
	);
	const heroes = [
		{ pick: /Marta Cordame/, name: "Marta Cordame", owner: ana },
		{ pick: /Nilo Passo-Leve/, name: "Nilo Passo-Leve", owner: bruno },
		{ pick: /Téo Candeia/, name: "Téo Candeia", owner: carla },
	];
	for (const hero of heroes) {
		await gm.page.goto(`${BASE}/sheets/new`, { waitUntil: "domcontentloaded" });
		await gm.page.getByRole("button", { name: hero.pick }).click();
		// O assistente ignora de propósito um toque em Criar nos primeiros 600 ms da revisão.
		await wait(700);
		await gm.page.getByRole("button", { name: "Criar ficha" }).click();
		const who = gm.page.getByRole("combobox", { name: `Quem joga com ${hero.name}` });
		await who.click();
		await gm.page.getByRole("option", { name: new RegExp(hero.owner.name) }).click();
		await gm.page.waitForFunction(
			(label) => document.querySelector(`[aria-label="${label}"]`)?.textContent?.includes("Teste"),
			`Quem joga com ${hero.name}`,
		);
	}
	const sheets = await rest(ana, "characters?select=name,data->health");
	check("as três fichas existem e a mesa as enxerga", sheets.rows?.length === 3);

	// 5. Mesa, cena e peças
	stage = "Mesa, cena e peças";
	await gm.page.goto(`${BASE}/campaigns/${campaignId}/vtt`, { waitUntil: "domcontentloaded" });
	await gm.page.getByRole("button", { name: /Criar primeira cena/ }).click();
	await gm.page.getByRole("button", { name: /Biblioteca de personagens/ }).click();
	const library = gm.page.getByRole("complementary", { name: "Biblioteca da mesa" });
	for (const hero of heroes) {
		await library.getByRole("button", { name: "Fichas", exact: true }).click();
		await library.getByRole("heading", { level: 3, name: hero.name }).waitFor();
		const names = await library.getByRole("heading", { level: 3 }).allTextContents();
		await library.getByRole("button", { name: "Colocar", exact: true }).nth(names.indexOf(hero.name)).click();
		await library.getByRole("button", { name: `Localizar ${hero.name}` }).waitFor();
	}
	await library.getByRole("button", { name: "Fechar biblioteca" }).click();
	await Promise.all(
		players.map(({ page }) => page.goto(`${BASE}/campaigns/${campaignId}/vtt`, { waitUntil: "domcontentloaded" })),
	);
	const tokenCounts = await Promise.all(
		everyone.map((who) =>
			until(
				() => table(who, () => window.__vtt_store__?.getState().tokens.length ?? 0),
				(n) => n === 3,
				{ timeout: 60000 },
			),
		),
	);
	check("os quatro veem as três peças na cena", tokenCounts.every((n) => n === 3), tokenCounts.join("/"));

	// 6. Rolagens simultâneas
	stage = "Rolagens simultâneas";
	const abilities = [/^Rolar Força/, /^Rolar Destreza/, /^Rolar Inteligência/];
	await Promise.all(
		players.map(async ({ page }, i) => {
			await page.getByRole("button", { name: `Abrir ficha de ${heroes[i].name}` }).click();
			const roll = page.getByRole("button", { name: abilities[i] }).first();
			for (let n = 0; n < 2; n++) {
				await roll.click({ timeout: 60000 * SLOW });
				await wait(300);
			}
		}),
	);
	const settled = (list) =>
		list[0].split(",").length === 6 && !list[0].includes("?") && list.every((d) => d === list[0]);
	const digests = await until(() => Promise.all(everyone.map(rollDigest)), settled, { timeout: 90000 });
	check(
		"seis rolagens simultâneas: histórico idêntico nos quatro",
		settled(digests),
		`${digests.map((d) => d.split(",").filter(Boolean).length).join("/")} rolagens`,
	);

	// 7. Rolagem secreta e sussurro
	stage = "Rolagem secreta e sussurro";
	await gm.page.getByRole("button", { name: /^Rolagens e chat/ }).click();
	const feed = gm.page.getByRole("complementary", { name: "Rolagens e chat" });
	await feed.getByRole("combobox", { name: "Modo da rolagem" }).click();
	await gm.page.getByRole("option", { name: /Secreta/ }).click();
	await feed.getByRole("textbox", { name: "Fórmula" }).fill("1d20+7");
	await feed.getByRole("button", { name: "Rolar", exact: true }).click();
	await feed.getByRole("button", { name: "Para toda a mesa" }).click();
	await gm.page.getByRole("button", { name: new RegExp(`^${ana.name} Teste`) }).click();
	const secret = `segredo-${run}`;
	await feed.getByRole("textbox", { name: "Mensagem" }).fill(secret);
	await feed.getByRole("button", { name: "Enviar" }).click();
	const whisperSeen = (who) =>
		until(
			() => rest(who, "vtt_whispers?select=message").then((r) => r.rows?.length ?? -1),
			(n) => n > 0,
			{ timeout: who === ana ? 20000 : 1500 },
		);
	const [toAna, toBruno, toCarla] = await Promise.all(players.map(whisperSeen));
	check("o sussurro chega só à destinatária (API)", toAna === 1 && toBruno === 0 && toCarla === 0, `${toAna}/${toBruno}/${toCarla}`);
	const secretTotals = await Promise.all(
		players.map((who) =>
			rest(who, "vtt_roll_results?select=total,vtt_rolls!inner(is_secret)&vtt_rolls.is_secret=eq.true").then(
				(r) => r.rows?.length ?? -1,
			),
		),
	);
	check("o total da rolagem secreta não sai para jogador (API)", secretTotals.every((n) => n === 0), secretTotals.join("/"));
	const onScreen = await table(bruno, () => {
		const s = window.__roll_store__.getState();
		return s.entries.filter((e) => e.isSecret && s.results[e.id]?.total !== undefined).length;
	});
	check("o total da rolagem secreta não aparece na tela de jogador", onScreen === 0);
	await feed.getByRole("button", { name: "Fechar rolagens e chat" }).click();

	// 8. Jogador não escreve o que não é dele
	stage = "Jogador não escreve o que não é dele";
	const marta = (await rest(gm, "characters?select=id&name=eq.Marta%20Cordame")).rows[0].id;
	const forbidden = [
		["editar a ficha de outro jogador", `characters?id=eq.${marta}`, "PATCH", { name: "x" }],
		["virar dono da campanha", `memberships?user_id=eq.${bruno.userId}`, "PATCH", { role: "owner" }],
		["renomear a campanha", `campaigns?id=eq.${campaignId}`, "PATCH", { name: "x" }],
		["apagar a campanha", `campaigns?id=eq.${campaignId}`, "DELETE"],
		["mover a peça de outro jogador", "vtt_tokens?name=eq.Marta%20Cordame", "PATCH", { x: 0, y: 0 }],
		["forjar o resultado de uma rolagem", "vtt_roll_results?roll_id=not.is.null", "PATCH", { total: 999 }],
		["inserir rolagem sem passar pelo servidor", "vtt_rolls", "POST", { campaign_id: campaignId, kind: "roll", formula: "1d20" }],
		["apagar o histórico de rolagens", `vtt_rolls?campaign_id=eq.${campaignId}`, "DELETE"],
		["apagar a cena", `vtt_scenes?campaign_id=eq.${campaignId}`, "DELETE"],
		["convidar alguém como dono", "invites", "POST", { campaign_id: campaignId, email: `x-${run}@teste.local`, role: "owner" }],
	];
	for (const [what, path, method, body] of forbidden) {
		const { status, rows } = await rest(bruno, path, { method, body });
		const blocked = status >= 400 || (Array.isArray(rows) && rows.length === 0);
		check(`jogador não consegue ${what}`, blocked, `HTTP ${status}`);
	}

	// 9. Combate
	stage = "Combate";
	await gm.page.getByRole("button", { name: "Combate", exact: true }).click();
	await table(gm, () => {
		const s = window.__vtt_store__.getState();
		s.setSelectedTokenIds(s.tokens.map((t) => t.id));
	});
	const combat = gm.page.getByRole("complementary", { name: "Combate" });
	await combat.getByRole("button", { name: "Rolar d20 e adicionar" }).click();
	await combat.getByRole("button", { name: "Iniciar combate" }).click({ timeout: 60000 * SLOW });
	const order = combat.getByRole("list", { name: "Ordem de iniciativa" }).getByRole("listitem");
	await combat.getByText("Rodada 1").waitFor();
	const first = (await order.first().getAttribute("aria-label")) || "";
	const second = (await order.nth(1).getAttribute("aria-label")) || "";
	const acting = heroes.find((h) => h.name === first);
	check("a iniciativa ordena os três e o combate começa", (await order.count()) === 3 && Boolean(acting), first);
	if (acting) {
		const { page } = acting.owner;
		await page.keyboard.press("Escape");
		const end = page.getByRole("button", { name: "Encerrar turno" });
		await end.waitFor({ timeout: 30000 * SLOW });
		const others = players.filter((p) => p !== acting.owner);
		await others[0].page.keyboard.press("Escape");
		check(
			"só quem está na vez vê Encerrar turno",
			(await others[0].page.getByRole("button", { name: "Encerrar turno" }).count()) === 0,
		);
		const turn = (who) => table(who, () => window.__combat_store__.getState().turnId);
		const was = await turn(gm);
		await end.click();
		const passed = (ids) => ids.every((id) => id && id !== was && id === ids[0]);
		const turns = await until(() => Promise.all(everyone.map(turn)), passed);
		const now = await gm.page.getByRole("region", { name: "Vez na planta" }).innerText().catch(() => "");
		check("o jogador encerra o turno e a vez passa para os quatro", passed(turns), now.replace(/\s+/g, " ").slice(0, 60) || second);
	}
	await combat.getByRole("button", { name: "Fechar combate" }).click();

	// 10. PV: mestre e jogadora ao mesmo tempo
	stage = "PV: mestre e jogadora ao mesmo tempo";
	const before = await heroHp(gm, "Marta");
	await table(gm, () => {
		const s = window.__vtt_store__.getState();
		s.setShowCharacterSheetId(s.tokens.find((t) => t.name.startsWith("Marta")).id);
	});
	await gm.page.getByRole("button", { name: /^Pontos de vida: \d+ \/ \d+/ }).click();
	await ana.page.keyboard.press("Escape");
	await ana.page.getByRole("button", { name: "Abrir ficha de Marta Cordame" }).click();
	await ana.page.getByRole("button", { name: /^Pontos de vida: \d+/ }).click();
	const hpDialog = ana.page.getByRole("dialog", { name: /Pontos de vida/ });
	await Promise.all([
		(async () => {
			for (let n = 0; n < 3; n++) await hpDialog.getByRole("button", { name: "Tirar 1 PV" }).click();
		})(),
		gm.page.getByRole("button", { name: "Tirar 5 PV" }).click(),
	]);
	const expected = before - 8;
	const after = await Promise.all(everyone.map((who) => until(() => heroHp(who, "Marta"), (hp) => hp === expected)));
	const stored = (await rest(gm, `characters?select=data->health&id=eq.${marta}`)).rows[0].health;
	check(
		"dano do mestre e da jogadora ao mesmo tempo fecha a conta em todos",
		after.every((hp) => hp === expected) && Number(stored) === expected,
		`${before} → ${after.join("/")} (banco ${stored})`,
	);

	// 11. 0 PV
	stage = "0 PV";
	for (let hp = expected; hp > 0; hp -= 1) await hpDialog.getByRole("button", { name: "Tirar 1 PV" }).click();
	await until(() => heroHp(ana, "Marta"), (hp) => hp === 0);
	await ana.page.keyboard.press("Escape");
	check(
		"a 0 PV a jogadora recebe os testes contra a morte",
		await ana.page
			.getByRole("button", { name: "Rolar contra a morte" })
			.waitFor({ timeout: 30000 * SLOW })
			.then(() => true, () => false),
	);

	check("nenhum erro de script nas quatro telas", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
	await browser.close();
	await server.close();
}

main()
	.catch(async (error) => {
		check(`o roteiro chega ao fim (parou em: ${stage})`, false, String(error?.message || error).split("\n").slice(0, 3).join(" ").slice(0, 400));
		for (const { name, page } of screens) {
			const text = await page
				.locator("body")
				.innerText({ timeout: 3000 })
				.catch(() => "(sem resposta)");
			console.log(`  ${name} em ${page.url().replace(/^https?:\/\/[^/]+/, "")}: ${text.replace(/\s+/g, " ").slice(0, 260)}`);
		}
	})
	.finally(() => {
		const failed = results.filter((r) => !r.ok);
		console.log(`\n${results.length - failed.length} de ${results.length} verificações passaram.`);
		process.exit(failed.length ? 1 : 0);
	});
