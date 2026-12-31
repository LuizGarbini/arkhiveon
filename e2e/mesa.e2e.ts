import type { Page } from "@playwright/test";
import {
	colocarJogadorNaCampanha,
	criarCampanha,
	criarConta,
	expect,
	test,
} from "./apoio";

/** O mapa da mesa: um canvas visível e com tamanho de tela, não um resto de 0 px. */
async function esperarCanvasDaMesa(pagina: Page) {
	const canvas = pagina.locator("canvas:visible").first();
	await expect(canvas).toBeVisible({ timeout: 60_000 });
	await expect
		.poll(async () => {
			const caixa = await canvas.boundingBox();
			return Math.min(caixa?.width ?? 0, caixa?.height ?? 0);
		})
		.toBeGreaterThan(300);
}

test("mestre e jogador abrem a mesa virtual e veem o canvas", async ({
	abrirComo,
}) => {
	const mestre = await criarConta("mestre");
	const jogador = await criarConta("jogador");
	const campanha = await criarCampanha(mestre);
	await colocarJogadorNaCampanha(mestre, jogador, campanha);
	const mesa = `/campaigns/${campanha.id}/vtt`;

	// Sem cena, o jogador entra e fica aguardando: ainda não há mapa.
	const doJogador = await abrirComo(jogador);
	await doJogador.goto(mesa);
	await expect(
		doJogador.getByText("Aguardando a cena do mestre"),
	).toBeVisible();
	await expect(doJogador.locator("canvas:visible")).toHaveCount(0);

	// O mestre abre a mesa em branco: a primeira cena já entra em jogo.
	const doMestre = await abrirComo(mestre);
	await doMestre.goto(mesa);
	await doMestre.getByRole("button", { name: /Criar primeira cena/ }).click();
	await esperarCanvasDaMesa(doMestre);
	await expect(doMestre.getByText(/^Jogadores veem:/)).toBeVisible();
	await expect(
		doMestre.getByRole("button", { name: "Névoa de Guerra" }),
	).toBeVisible();

	// O jogador abre a mesma mesa e vê o mapa, sem as ferramentas do mestre.
	await doJogador.goto(mesa);
	await esperarCanvasDaMesa(doJogador);
	await expect(doJogador.getByText("Aguardando a cena do mestre")).toHaveCount(
		0,
	);
	await expect(
		doJogador.getByRole("button", { name: "Névoa de Guerra" }),
	).toHaveCount(0);
});
