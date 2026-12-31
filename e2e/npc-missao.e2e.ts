import {
	criarCampanha,
	criarConta,
	esperarNoBanco,
	expect,
	sufixo,
	test,
} from "./apoio";

test("mestre cria um NPC e ele aparece na lista", async ({ abrirComo }) => {
	const mestre = await criarConta("mestre");
	const campanha = await criarCampanha(mestre);
	const nome = `Bento Taberneiro ${sufixo()}`;
	const pagina = await abrirComo(mestre);
	const conteudo = pagina.getByRole("main", { name: "Conteúdo principal" });

	await pagina.goto("/npcs");
	await conteudo.getByRole("button", { name: /^Novo NPC/ }).click();

	const formulario = pagina.getByRole("dialog", { name: "Novo NPC" });
	// Os rótulos do formulário não estão ligados aos campos: vai pelo placeholder.
	await formulario.getByPlaceholder("Ex: Bob, o Taberneiro").fill(nome);
	await formulario.getByPlaceholder("Ex: Mercador").fill("Taberneiro");
	await formulario.getByRole("button", { name: "Salvar NPC" }).click();

	// Salvar abre o registro recém-criado.
	await expect(pagina).toHaveURL(/\/npcs\/[0-9a-f-]{36}/);
	await expect(conteudo.getByText(nome).first()).toBeVisible();

	await esperarNoBanco(mestre, "npcs", campanha);
	await pagina.goto("/npcs");
	await expect(conteudo.getByText(nome)).toBeVisible();
});

test("mestre registra uma missão e ela aparece na lista", async ({
	abrirComo,
}) => {
	const mestre = await criarConta("mestre");
	const campanha = await criarCampanha(mestre);
	const titulo = `Resgatar o faroleiro ${sufixo()}`;
	const pagina = await abrirComo(mestre);
	const conteudo = pagina.getByRole("main", { name: "Conteúdo principal" });

	await pagina.goto("/quests");
	await conteudo.getByRole("button", { name: /^Nova Missão/ }).click();

	const formulario = pagina.getByRole("dialog", {
		name: "Registrar Nova Missão",
	});
	await formulario
		.getByPlaceholder("Ex: Matar a Calamidade Usagi, Pintar a Sereia...")
		.fill(titulo);
	await formulario
		.getByPlaceholder("O que o grupo precisa realizar exatamente...")
		.fill("Encontrar o faroleiro antes da maré subir.");
	await formulario.getByRole("button", { name: "Criar Missão" }).click();

	await expect(formulario).toBeHidden();
	await expect(conteudo.getByText(titulo)).toBeVisible();

	// Continua lá depois de recarregar: foi para o banco, não só para a tela.
	await esperarNoBanco(mestre, "campaign_quests", campanha);
	await pagina.reload();
	await expect(conteudo.getByText(titulo)).toBeVisible();
});
