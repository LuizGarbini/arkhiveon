// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearSavedOutbox, readSavedOutbox } from "./outbox-storage";
import type { OutboxItem } from "./roll-store";

const item = (clientKey: string, message = "Alguém me ouve?"): OutboxItem => ({
	clientKey,
	campaignId: "camp",
	sceneId: "cena",
	authorId: "lia",
	characterId: null,
	content: { kind: "chat", message },
	status: "sending",
});

/** Recarregar a página é montar o módulo do zero com o mesmo aparelho. */
async function reload() {
	vi.resetModules();
	return (await import("./roll-store")).useRollStore;
}

beforeEach(() => localStorage.clear());

describe("envios guardados no aparelho", () => {
	it("a mensagem sem confirmação volta como não enviada, com a mesma chave", async () => {
		(await reload()).getState().putOutbox(item("a"));
		expect((await reload()).getState().outbox).toEqual([
			{
				...item("a"),
				status: "error",
				error: "A página fechou antes da confirmação da mesa.",
			},
		]);
	});

	it("confirmada ou descartada, não volta", async () => {
		const store = await reload();
		store.getState().putOutbox(item("a"));
		store.getState().putOutbox(item("b"));
		store.getState().removeOutbox("a");
		store.getState().upsertEntry({
			id: "linha",
			campaignId: "camp",
			sceneId: "cena",
			sessionId: "s",
			authorId: "lia",
			characterId: null,
			kind: "chat",
			formula: null,
			label: null,
			message: "Alguém me ouve?",
			isSecret: false,
			createdAt: "2026-12-16T00:00:00.000Z",
			clientKey: "b",
		});
		expect((await reload()).getState().outbox).toEqual([]);
	});

	it("outra aba não apaga o envio desta, e a ordem do primeiro envio fica", async () => {
		vi.useFakeTimers({ now: 1000 });
		const first = await reload();
		const second = await reload();
		first.getState().putOutbox(item("a"));
		vi.setSystemTime(2000);
		second.getState().putOutbox(item("b"));
		vi.setSystemTime(3000);
		first.getState().putOutbox({ ...item("a"), status: "error", error: "x" });
		expect(readSavedOutbox().map((i) => i.clientKey)).toEqual(["a", "b"]);
		vi.useRealTimers();
	});

	it("descarta o que venceu ou não dá para ler, e limpa ao sair da conta", async () => {
		const store = await reload();
		store.getState().putOutbox(item("a"));
		localStorage.setItem("arkhiveon:outbox:quebrado", "{");
		localStorage.setItem("outra-chave", "fica");
		expect(readSavedOutbox()).toHaveLength(1);
		expect(localStorage.getItem("arkhiveon:outbox:quebrado")).toBeNull();
		expect(readSavedOutbox(Date.now() + 8 * 864e5)).toEqual([]);
		store.getState().putOutbox(item("c"));
		clearSavedOutbox();
		expect(localStorage.length).toBe(1);
	});
});
