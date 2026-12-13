import { afterEach, expect, it, vi } from "vitest";
import { loadFeed, mapFeedEntry, mapRollResult } from "./feed-sync";
import { useRollStore } from "./roll-store";

const from = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase", () => ({ getSupabase: () => ({ from }) }));
vi.mock("@/components/ui/toast", () => ({ showToast: vi.fn() }));

const older = {
	id: "older",
	campaign_id: "campaign",
	scene_id: "scene",
	session_id: "session",
	author_id: "author",
	kind: "roll",
	formula: "1d20",
	created_at: "2026-12-13T00:00:00.000Z",
};
const newer = {
	...older,
	id: "newer",
	created_at: "2026-12-13T00:00:01.000Z",
};
const newerResult = {
	roll_id: newer.id,
	total: 17,
	details: { formula: "1d20", rolls: [17] },
};

afterEach(() => {
	useRollStore.getState().reset();
	from.mockReset();
});

it("preserva rolagens recebidas durante a atualização do histórico", async () => {
	let resolveHistory!: (rows: { data: [typeof older] }) => void;
	const historicalRows = new Promise<{ data: [typeof older] }>((resolve) => {
		resolveHistory = resolve;
	});
	from.mockImplementation((table: string) => {
		const query = {
			select: () => query,
			eq: () => query,
			order: () =>
				table === "vtt_rolls" ? historicalRows : Promise.resolve({ data: [] }),
			maybeSingle: () =>
				Promise.resolve({ data: { current_feed_session_id: "session" } }),
			in: () => Promise.resolve({ data: [] }),
		};
		return query;
	});
	const history = loadFeed("campaign", { quiet: true });
	const liveEntry = mapFeedEntry(newer);
	const liveResult = mapRollResult(newerResult);
	if (!liveEntry || !liveResult) throw Error("Rolagem de teste inválida.");
	useRollStore.getState().upsertEntry(liveEntry);
	useRollStore.getState().setResult(liveResult);
	const obsoleteEntry = {
		...liveEntry,
		id: "obsolete",
		sessionId: "old-session",
	};
	const secretEntry = { ...liveEntry, id: "secret", isSecret: true };
	useRollStore.getState().upsertEntry(obsoleteEntry);
	useRollStore.getState().upsertEntry(secretEntry);
	useRollStore.getState().setResult({ ...liveResult, rollId: secretEntry.id });
	resolveHistory({ data: [older] });
	await history;

	const state = useRollStore.getState();
	expect(state.entries.map(({ id }) => id)).toEqual([
		"older",
		"newer",
		"secret",
	]);
	expect(state.results).toEqual({ newer: liveResult });
});
