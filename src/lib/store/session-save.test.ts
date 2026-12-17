import { beforeEach, expect, it, vi } from "vitest";

const remote = vi.hoisted(() => ({
	update: vi.fn(),
	create: vi.fn(),
	activity: vi.fn(),
}));
vi.mock("../remote-store", async (original) => ({
	...(await original<typeof import("../remote-store")>()),
	updateRemoteEntity: remote.update,
	createRemoteEntity: remote.create,
	createRemoteActivity: remote.activity,
}));

import { sessionDefaults, useRPGStore } from "@/lib/store";

const store = useRPGStore.getState;
const denied = {
	code: "42501",
	message:
		'new row violates row-level security policy for table "activity_log"',
};

beforeEach(() => {
	for (const call of Object.values(remote)) call.mockReset();
	remote.activity.mockResolvedValue(undefined);
	useRPGStore.setState({
		activeCampaignId: "mesa",
		userPlan: "pro",
		sessions: [
			{ ...sessionDefaults, id: "s1", createdAt: 1, summary: "Antes" },
		],
	});
});

it("recusa do banco volta o texto antigo e fala português", async () => {
	remote.update.mockRejectedValue(denied);
	await expect(
		store().updateSession("s1", { summary: "Depois" }),
	).rejects.toThrow(/Só o mestre e os co-mestres/);
	expect(store().sessions[0].summary).toBe("Antes");
	expect(remote.activity).not.toHaveBeenCalled();
});

it("histórico que falha não desfaz a sessão salva", async () => {
	remote.update.mockResolvedValue(undefined);
	remote.activity.mockRejectedValue(denied);
	await store().updateSession("s1", { summary: "Depois" });
	expect(store().sessions[0].summary).toBe("Depois");
});

it("sessão nova que não salvou sai da lista", async () => {
	remote.create.mockRejectedValue(new TypeError("Failed to fetch"));
	await expect(store().addSession({ title: "Nova" })).rejects.toThrow(
		/Sem conexão/,
	);
	expect(store().sessions).toHaveLength(1);
});
