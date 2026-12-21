import { describe, expect, it } from "vitest";
import { errorMessageForPeople } from "./error-copy";

const FALLBACK = "Não foi possível salvar. Confira a conexão e tente de novo.";

describe("errorMessageForPeople", () => {
	it("deixa passar mensagens escritas pelo app", () => {
		for (const text of [
			"Sessão inválida. Faça login novamente.",
			"Campanha ativa sem Mundo associado.",
			"Arquivo corrompido (sha256 não confere). Tente de novo.",
			"Falha ao carregar imagem.",
		]) {
			expect(errorMessageForPeople(new Error(text), FALLBACK)).toBe(text);
		}
	});

	it("troca texto técnico pela mensagem de reserva", () => {
		for (const raw of [
			'new row violates row-level security policy for table "campaigns"',
			"TypeError: Failed to fetch",
			"JWT expired",
			"HTTP 503",
			"duplicate key value violates unique constraint",
			"Network request failed",
			"[createCampaign] boom",
			"",
		]) {
			expect(errorMessageForPeople(new Error(raw), FALLBACK)).toBe(FALLBACK);
		}
	});

	it("reescreve 'Erro ao <ação>: <detalhe>' sem o detalhe", () => {
		expect(
			errorMessageForPeople(
				"Erro ao atualizar campanha: permission denied for table campaigns",
				FALLBACK,
			),
		).toBe(
			"Não foi possível atualizar campanha. Confira a conexão e tente de novo.",
		);
		expect(errorMessageForPeople("Erro ao deletar campanha: x", FALLBACK)).toBe(
			"Não foi possível excluir campanha. Confira a conexão e tente de novo.",
		);
	});

	it("aceita erro do Supabase como objeto e valores sem mensagem", () => {
		expect(
			errorMessageForPeople(
				{ message: "permission denied", code: "42501" },
				FALLBACK,
			),
		).toBe(FALLBACK);
		expect(errorMessageForPeople(undefined, FALLBACK)).toBe(FALLBACK);
		expect(errorMessageForPeople("x".repeat(300), FALLBACK)).toBe(FALLBACK);
	});
});
