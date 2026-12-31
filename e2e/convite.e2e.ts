import { criarCampanha, criarConta, expect, test } from "./apoio";

test("mestre convida pelo e-mail e o jogador entra pelo link da mesa", async ({
	abrirComo,
}) => {
	const mestre = await criarConta("mestre");
	const jogador = await criarConta("jogador");
	const campanha = await criarCampanha(mestre);

	const doMestre = await abrirComo(mestre);
	await doMestre.goto("/dashboard");
	await doMestre.getByRole("button", { name: /Convidar Jogadores/ }).click();

	const membros = doMestre.getByRole("dialog");
	await membros.getByLabel("E-mail do convidado").fill(jogador.email);
	await membros.getByRole("button", { name: "Convidar", exact: true }).click();
	await expect(membros.getByText(jogador.email)).toBeVisible();
	await expect(membros.getByText(/Ainda não entrou/)).toBeVisible();

	const link = await membros.getByLabel("Link da mesa").inputValue();
	expect(new URL(link).pathname).toBe(`/join/${campanha.id}`);

	// O jogador não tem campanha nenhuma: abrir o link já é entrar.
	const doJogador = await abrirComo(jogador);
	await doJogador.goto(new URL(link).pathname);
	await expect(doJogador).toHaveURL(/\/dashboard$/);
	const painel = doJogador.getByRole("main", { name: "Conteúdo principal" });
	await expect(
		painel.getByRole("heading", { name: campanha.nome }),
	).toBeVisible();
	await expect(
		doJogador.getByRole("button", { name: "Trocar Mundo ou campanha" }),
	).toContainText("Jogador");

	// Para o mestre, o convite pendente virou participante.
	await doMestre.reload();
	await doMestre.getByRole("button", { name: /Convidar Jogadores/ }).click();
	await expect(
		membros.getByRole("button", { name: /^Remover / }),
	).toBeVisible();
	await expect(membros.getByText(/Ainda não entrou/)).toHaveCount(0);
});

test("quem não foi convidado não entra pelo link", async ({ abrirComo }) => {
	const mestre = await criarConta("mestre");
	const intruso = await criarConta("visitante");
	const campanha = await criarCampanha(mestre);

	// O servidor recusa com o código P0002, que a API devolve como HTTP 500:
	// é a resposta prevista deste fluxo, não uma falha.
	const pagina = await abrirComo(intruso, {
		errosEsperados: [/\/rpc\/join_campaign_via_link/],
	});
	await pagina.goto(`/join/${campanha.id}`);

	await expect(
		pagina.getByRole("heading", { name: "Falta o mestre liberar seu e-mail" }),
	).toBeVisible();
	await expect(pagina.getByText(intruso.email)).toBeVisible();

	const { data } = await mestre.cliente
		.from("memberships")
		.select("user_id")
		.eq("campaign_id", campanha.id);
	expect(data).toEqual([{ user_id: mestre.id }]);
});
