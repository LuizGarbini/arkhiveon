import {
	criarCampanha,
	criarConta,
	esperarNoBanco,
	expect,
	sufixo,
	test,
} from "./apoio";

test("mestre cria uma ficha de personagem pelo assistente", async ({
	abrirComo,
}) => {
	const mestre = await criarConta("mestre");
	const campanha = await criarCampanha(mestre);
	const personagem = `Aldra ${sufixo()}`;
	const pagina = await abrirComo(mestre);
	const avancar = pagina.getByRole("button", { name: "Avançar" });

	await pagina.goto("/sheets/new");
	await expect(
		pagina.getByRole("heading", { name: "Escolha o Sistema de RPG" }),
	).toBeVisible();
	await pagina.getByRole("button", { name: /^D&D 5ª Edição \(2014\)/ }).click();
	await avancar.click();

	await expect(
		pagina.getByRole("heading", { name: /^Identidade & Informações/ }),
	).toBeVisible();
	// O rótulo "Nome do personagem" não está ligado ao campo: vai pelo placeholder.
	await pagina.getByPlaceholder("Ex: Aragorn, Lyra Cinzal...").fill(personagem);
	await pagina.getByPlaceholder("Guerreiro, Mago...").fill("Guerreira");
	await avancar.click();

	await expect(
		pagina.getByRole("heading", { name: "Organização dos Módulos da Ficha" }),
	).toBeVisible();
	await avancar.click();

	await expect(
		pagina.getByRole("heading", { name: /^Detalhes Mecânicos/ }),
	).toBeVisible();
	await avancar.click();

	await expect(
		pagina.getByRole("heading", { name: "Confira antes de criar" }),
	).toBeVisible();
	await expect(pagina.getByText(personagem)).toBeVisible();
	// O app ignora o envio nos primeiros 600 ms da revisão (proteção contra
	// toque duplo em "Avançar"): repete o clique até a ficha ser confirmada.
	const confirmada = pagina.getByRole("heading", {
		name: `${personagem} está na campanha`,
	});
	await expect(async () => {
		if (!(await confirmada.isVisible())) {
			await pagina
				.getByRole("button", { name: "Criar ficha" })
				.click({ timeout: 2_000 });
		}
		await expect(confirmada).toBeVisible({ timeout: 3_000 });
	}).toPass({ intervals: [300] });
	await expect(pagina.getByText("Ficha salva e confirmada.")).toBeVisible();

	await esperarNoBanco(mestre, "characters", campanha);

	// A ficha aparece na lista da campanha e abre.
	await pagina.goto("/characters");
	const naLista = pagina.getByRole("link", {
		name: `Abrir ficha de ${personagem}`,
	});
	await expect(naLista).toBeVisible();
	await naLista.click();
	await expect(pagina).toHaveURL(/\/sheets\/[0-9a-f-]{36}$/);
	await expect(
		pagina.getByRole("heading", { name: personagem }).first(),
	).toBeVisible();
});
