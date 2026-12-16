// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
	type TableFeedEntry,
	unseenMessages,
	useRollStore,
} from "./roll-store";

const initial = useRollStore.getState();
const line = (
	id: string,
	minute: number,
	over: Partial<TableFeedEntry> = {},
): TableFeedEntry => ({
	id,
	campaignId: "mesa",
	sceneId: "cais",
	sessionId: "s1",
	authorId: "mestre",
	characterId: null,
	kind: "chat",
	formula: null,
	label: null,
	message: `fala ${id}`,
	isSecret: false,
	createdAt: `2026-12-16T20:${String(minute).padStart(2, "0")}:00.000Z`,
	...over,
});
const snapshot = (entries: TableFeedEntry[]) => ({
	entries,
	results: {},
	sessionId: "s1",
	sessionStartedAt: null,
	sessionNumber: 1,
});
const unseen = (userId = "odila", sceneId = "cais") =>
	unseenMessages(useRollStore.getState(), userId, sceneId).map(({ id }) => id);

describe("mensagens não vistas", () => {
	beforeEach(() => useRollStore.setState(initial, true));

	it("não conta o histórico ao entrar, só o que chega depois", () => {
		const table = useRollStore.getState();
		table.openFeed();
		table.applyFeed(snapshot([line("antiga", 1)]));
		expect(unseen()).toEqual([]);
		table.upsertEntry(line("nova", 2));
		table.upsertEntry(line("minha", 3, { authorId: "odila" }));
		table.upsertEntry(line("dado", 4, { kind: "roll", message: null }));
		table.upsertEntry(line("outra-cena", 5, { sceneId: "torre" }));
		expect(unseen()).toEqual(["nova"]);
	});

	it("trata os sussurros antigos, lidos depois, como passado", () => {
		const table = useRollStore.getState();
		table.openFeed();
		table.applyFeed(snapshot([line("antiga", 1)]));
		const whisper = { kind: "whisper" as const, recipientIds: ["odila"] };
		table.upsertEntry(line("sussurro-antigo", 2, whisper));
		expect(unseen()).toEqual([]);
		table.setWhispers("ready");
		expect(unseen()).toEqual([]);
		table.upsertEntry(line("sussurro-novo", 3, whisper));
		expect(unseen()).toEqual(["sussurro-novo"]);
		expect(unseen("bento")).toEqual([]);
	});

	it("avisa a primeira fala da mesa, que também abre a sessão", () => {
		const table = useRollStore.getState();
		table.openFeed();
		table.applyFeed({ ...snapshot([]), sessionId: null });
		table.upsertEntry(line("primeira", 1));
		table.applyFeed(snapshot([line("primeira", 1)]));
		table.upsertEntry(
			line("segredo", 2, { kind: "whisper", recipientIds: ["odila"] }),
		);
		table.setWhispers("ready");
		expect(unseen()).toEqual(["primeira", "segredo"]);
	});

	it("abrir e fechar a conversa zera a conta", () => {
		const table = useRollStore.getState();
		table.applyFeed(snapshot([]));
		table.upsertEntry(line("a", 1));
		table.setPanelOpen(true);
		table.upsertEntry(line("b", 2));
		expect(unseen()).toEqual([]);
		table.setPanelOpen(false);
		expect(unseen()).toEqual([]);
		table.upsertEntry(line("c", 3));
		// Abrir outro painel repete "fechado" e não pode marcar como visto.
		table.setPanelOpen(false);
		expect(unseen()).toEqual(["c"]);
	});

	it("conta o que chegou durante uma queda de conexão", () => {
		const table = useRollStore.getState();
		table.applyFeed(snapshot([line("a", 1)]));
		table.applyFeed(snapshot([line("a", 1), line("perdida", 2)]));
		expect(unseen()).toEqual(["perdida"]);
	});

	it("recarregar não transforma mensagem nova em passado", () => {
		localStorage.clear();
		const table = useRollStore.getState();
		table.openFeed("mesa:odila");
		table.applyFeed(snapshot([line("antiga", 1)]));
		table.setWhispers("ready");
		const whisper = { kind: "whisper" as const, recipientIds: ["odila"] };
		const all = [line("antiga", 1), line("nova", 2)];
		table.upsertEntry(all[1]);
		useRollStore.setState(initial, true);
		table.openFeed("mesa:odila");
		table.applyFeed(snapshot(all));
		table.upsertEntry(line("segredo", 3, whisper));
		table.setWhispers("ready");
		expect(unseen()).toEqual(["nova", "segredo"]);

		// Lida com o painel aberto, continua lida depois de recarregar.
		table.setPanelOpen(true);
		table.upsertEntry(line("lida", 4));
		useRollStore.setState(initial, true);
		table.openFeed("mesa:odila");
		table.applyFeed(snapshot([...all, line("lida", 4)]));
		expect(unseen()).toEqual([]);
		// Outra conta no mesmo aparelho começa do zero.
		table.openFeed("mesa:bento");
		expect(useRollStore.getState().seenAt).toBeNull();
	});
});
