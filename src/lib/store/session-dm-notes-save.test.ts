import { beforeEach, expect, it, vi } from "vitest";

const remote = vi.hoisted(() => ({
	updateRemoteEntity: vi.fn(
		async (_kind: string, entity: Record<string, unknown>) => entity,
	),
	createRemoteActivity: vi.fn(async () => {}),
}));
vi.mock("../remote-store", async (original) => ({
	...(await original<typeof import("../remote-store")>()),
	...remote,
}));

import { useRPGStore } from "../store";
import { sessionDefaults } from "./session-slice";
import type { Session } from "./types";

function saveWith(known: Partial<Session>, change: Partial<Session>) {
	const session = { ...sessionDefaults, id: "s1", createdAt: 1, ...known };
	useRPGStore.setState({
		activeCampaignId: "c1",
		sessions: [session as Session],
	});
	useRPGStore.getState().updateSession("s1", change);
	return remote.updateRemoteEntity.mock.calls[0][1];
}

beforeEach(() => remote.updateRemoteEntity.mockClear());

it("marca a nota como alterada só quando o texto mudou", () => {
	const known = { dmNotes: "Irene é a traidora" };
	expect(saveWith(known, { title: "Cais" }).dmNotesChanged).toBe(false);
	remote.updateRemoteEntity.mockClear();
	expect(saveWith(known, { dmNotes: "" }).dmNotesChanged).toBe(true);
});

it("não manda apagar uma nota que ainda não chegou à tela", () => {
	const sent = saveWith({ dmNotes: undefined }, { title: "Cais", dmNotes: "" });
	expect(sent.dmNotesChanged).toBeUndefined();
});
