// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import type { Quest, RPGState } from "./types";

const remote = vi.hoisted(() => ({
	createRemoteEntity: vi.fn(),
	updateRemoteEntity: vi.fn(),
	deleteRemoteEntity: vi.fn(),
	createRemoteActivity: vi.fn(),
	readGroupRecord: vi.fn(),
}));
vi.mock("../remote-store", () => ({
	...remote,
	isMissingGroupTable: (error: { code?: string }) => error.code === "PGRST205",
}));

import {
	mergeGroupRecords,
	readLocalGroupRecords,
	saveGroupRecord,
	uploadLocalGroupRecords,
} from "./group-records";

const quest = (id: string, title = id) => ({ id, title }) as Quest;
let state: RPGState;
const get = () => state;
const set = (
	partial: Partial<RPGState> | ((s: RPGState) => Partial<RPGState>),
) => {
	state = {
		...state,
		...(typeof partial === "function" ? partial(state) : partial),
	};
};
const settle = () => new Promise((resolve) => setTimeout(resolve));

beforeEach(() => {
	localStorage.clear();
	for (const mock of Object.values(remote))
		mock.mockReset().mockResolvedValue(undefined);
	state = {
		activeCampaignId: "mesa",
		groupRecordsStatus: "ready",
		quests: [],
		partyLoot: [],
		activityLog: [],
		syncError: null,
	} as unknown as RPGState;
});

it("grava no servidor e desfaz só o registro que falhou", async () => {
	saveGroupRecord(get, set, "quest", null, quest("a"));
	remote.createRemoteEntity.mockRejectedValueOnce(new Error("caiu"));
	saveGroupRecord(get, set, "quest", null, quest("b"));
	expect(state.quests).toHaveLength(2);
	await settle();
	expect(state.quests.map(({ id }) => id)).toEqual(["a"]);
	expect(state.syncError).toBeTruthy();
	expect(readLocalGroupRecords("mesa").quests).toEqual([]);
});

it("falha no histórico não desfaz a missão gravada", async () => {
	remote.createRemoteActivity.mockRejectedValueOnce(new Error("histórico"));
	saveGroupRecord(get, set, "quest", null, quest("a"));
	await settle();
	expect(state.quests).toHaveLength(1);
	expect(state.syncError).toBeNull();
});

it("a falha de uma edição antiga não apaga a mais nova", async () => {
	const [old, mid, last] = [quest("a"), quest("a", "x"), quest("a", "y")];
	state.quests = [old];
	remote.updateRemoteEntity.mockRejectedValueOnce(new Error("caiu"));
	saveGroupRecord(get, set, "quest", old, mid);
	saveGroupRecord(get, set, "quest", mid, last);
	await settle();
	expect(state.quests[0].title).toBe("y");
});

it("sem a tabela, guarda no aparelho e sobe quando ela chega", async () => {
	remote.createRemoteEntity.mockRejectedValueOnce({ code: "PGRST205" });
	saveGroupRecord(get, set, "quest", null, quest("a"));
	await settle();
	expect(state.groupRecordsStatus).toBe("local");
	expect(state.quests).toHaveLength(1);
	saveGroupRecord(get, set, "quest", null, quest("b"));
	expect(readLocalGroupRecords("mesa").quests).toHaveLength(2);

	expect(
		mergeGroupRecords("mesa", { quests: null, partyLoot: null }),
	).toMatchObject({ groupRecordsStatus: "local" });
	set(mergeGroupRecords("mesa", { quests: [], partyLoot: [] }));
	remote.createRemoteEntity.mockRejectedValueOnce({ code: "23505" });
	await uploadLocalGroupRecords(get, set, "mesa");
	expect(readLocalGroupRecords("mesa").quests).toEqual([]);

	// Uma subida que falha continua guardada para a próxima vez.
	localStorage.setItem(
		"arkhiveon:grupo:mesa",
		JSON.stringify({ quests: [quest("c")], partyLoot: [] }),
	);
	remote.createRemoteEntity.mockRejectedValueOnce(new Error("caiu"));
	await uploadLocalGroupRecords(get, set, "mesa");
	expect(readLocalGroupRecords("mesa").quests).toHaveLength(1);
});

it("a edição feita antes da migração vence a cópia que veio da importação", async () => {
	const edited = { ...quest("a", "Concluída aqui"), updatedAt: 20 } as Quest;
	const same = { ...quest("b"), updatedAt: 10 } as Quest;
	localStorage.setItem(
		"arkhiveon:grupo:mesa",
		JSON.stringify({ quests: [edited, same], partyLoot: [] }),
	);
	state.quests = [quest("a", "Original"), quest("b", "Mudou no servidor")];
	remote.createRemoteEntity.mockRejectedValue({ code: "23505" });
	remote.readGroupRecord.mockResolvedValue({ updatedAt: 10 });
	await uploadLocalGroupRecords(get, set, "mesa");
	expect(remote.updateRemoteEntity).toHaveBeenCalledExactlyOnceWith(
		"quest",
		edited,
		"mesa",
	);
	expect(state.quests.map(({ title }) => title)).toEqual([
		"Concluída aqui",
		"Mudou no servidor",
	]);
	expect(readLocalGroupRecords("mesa").quests).toEqual([]);
});

it("o nome de uma missão secreta não vai para o histórico, que todos leem", async () => {
	const secret = { ...quest("a"), visibility: "master_secret" } as Quest;
	saveGroupRecord(get, set, "quest", secret, { ...secret, title: "x" });
	saveGroupRecord(get, set, "quest", secret, null);
	await settle();
	expect(remote.updateRemoteEntity).toHaveBeenCalledOnce();
	expect(remote.createRemoteActivity).not.toHaveBeenCalled();
});
