import { describe, expect, it } from "vitest";
import { getErrorDetails } from "./global-error";

const SCREEN_FAILED_TITLE = "Esta tela não abriu";

describe("getErrorDetails", () => {
	it("nunca devolve a mensagem crua do erro", () => {
		for (const error of [
			new Error("Falha interna"),
			"  erro lançado como texto  ",
			{ code: "SYNC_FAILED", message: "Falha de sincronização" },
			new AggregateError([new Error("Falha interna")]),
		]) {
			const details = getErrorDetails(error);
			expect(details.title).toBe(SCREEN_FAILED_TITLE);
			expect(details.message).toContain("Tente de novo");
			expect(details.needsReload).toBe(false);
		}
	});

	it("Error genérico e string não têm código", () => {
		expect(getErrorDetails(new Error("")).code).toBeUndefined();
		expect(getErrorDetails("erro").code).toBeUndefined();
	});

	it("usa o nome do erro ou o código do objeto como código para o suporte", () => {
		expect(getErrorDetails(new TypeError("x")).code).toBe("TypeError");
		expect(getErrorDetails({ code: "PREVIEW_OBJECT_ERROR" }).code).toBe(
			"PREVIEW_OBJECT_ERROR",
		);
		expect(getErrorDetails({ code: "x".repeat(80) }).code?.length).toBe(61);
	});

	it("versão nova do app (pedaço do app não baixou) pede para recarregar", () => {
		const details = getErrorDetails(
			new TypeError(
				"Failed to fetch dynamically imported module: /assets/sheet.js",
			),
		);

		expect(details.title).toBe("Saiu uma versão nova");
		expect(details.needsReload).toBe(true);
		expect(details.code).toBeUndefined();
	});

	it("sem internet: pede para conferir a conexão", () => {
		const details = getErrorDetails(new Error("Failed to fetch"), {
			isOffline: true,
		});

		expect(details.title).toBe("Você está sem internet");
		expect(details.needsReload).toBe(false);
	});
});
