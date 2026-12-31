import {
	criarCampanha,
	criarConta,
	esperarNoBanco,
	expect,
	sufixo,
	test,
} from "./apoio";

test("mestre registra uma sessão e ela aparece na lista de crônicas", async ({
	abrirComo,
}) => {
	const mestre = await criarConta("mestre");
	const campanha = await criarCampanha(mestre);
	const titulo = `A Caverna dos Goblins ${sufixo()}`;
	const pagina = await abrirComo(mestre);
	const lista = pagina.getByRole("main", { name: "Conteúdo principal" });

	await pagina.goto("/sessions");
	await expect(lista.getByText("Nenhuma sessão registrada")).toBeVisible();
	await lista.getByRole("button", { name: "Nova Sessão" }).click();

	const formulario = pagina.getByRole("dialog", { name: "Nova Sessão" });
	// Os rótulos do formulário não estão ligados aos campos: vai pelo placeholder.
	await formulario.getByPlaceholder("Ex: A Caverna dos Goblins").fill(titulo);
	await formulario
		.getByPlaceholder("O grupo encontrou um tesouro e quase morreu...")
		.fill("O grupo desceu a caverna e voltou com o mapa do farol.");
	await formulario.getByRole("button", { name: "Criar Sessão" }).click();

	await expect(formulario).toBeHidden();
	await expect(lista.getByText(titulo)).toBeVisible();
	await expect(lista.getByText("Nenhuma sessão registrada")).toHaveCount(0);

	// Continua lá depois de recarregar: foi para o banco, não só para a tela.
	await esperarNoBanco(mestre, "sessions", campanha);
	await pagina.reload();
	await expect(lista.getByText(titulo)).toBeVisible();
});
