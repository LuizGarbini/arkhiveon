import { afterEach, expect, it, vi } from "vitest";
import { useRPGStore } from "@/lib/store";
import {
	hearsMember,
	loadFeed,
	mapFeedEntry,
	mapRollResult,
} from "./feed-sync";
import { useRollStore } from "./roll-store";

const from = vi.hoisted(() => vi.fn());
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase", () => ({ getSupabase: () => ({ from, rpc }) }));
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
				table === "vtt_rolls" ? query : Promise.resolve({ data: [] }),
			range: () => historicalRows,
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

it("consulta a sessão atual em páginas estáveis e busca as faces em lotes curtos", async () => {
	const rows = Array.from({ length: 1201 }, (_, index) => ({
		...older,
		id: `roll-${index}`,
	}));
	const filters = vi.fn();
	const batches: number[] = [];
	const orders: string[] = [];
	from.mockImplementation((table: string) => {
		const query = {
			select: () => query,
			eq: (field: string, value: string) => {
				if (table === "vtt_rolls") filters(field, value);
				return query;
			},
			order: (field: string) => {
				if (table !== "vtt_rolls") return Promise.resolve({ data: [] });
				orders.push(field);
				return query;
			},
			range: (start: number, end: number) =>
				Promise.resolve({ data: rows.slice(start, end + 1) }),
			maybeSingle: () =>
				Promise.resolve({ data: { current_feed_session_id: "session" } }),
			in: (_key: string, ids: string[]) => {
				batches.push(ids.length);
				return Promise.resolve({
					data: ids.map((roll_id) => ({ ...newerResult, roll_id })),
				});
			},
		};
		return query;
	});
	await loadFeed("campaign");
	expect(filters).toHaveBeenCalledWith("session_id", "session");
	expect(orders).toEqual([
		"created_at",
		"id",
		"created_at",
		"id",
		"created_at",
		"id",
	]);
	expect(Math.max(...batches)).toBeLessThanOrEqual(100);
	expect(Object.keys(useRollStore.getState().results)).toHaveLength(
		rows.length,
	);
	expect(useRollStore.getState().results["roll-1200"].total).toBe(17);
	const first = batches.length;
	rows.push({ ...older, id: "new-roll" });
	await loadFeed("campaign", { recovering: true });
	expect(batches.slice(first)).toEqual([1]);
	expect(useRollStore.getState().results["new-roll"].total).toBe(17);
});

it("relê a equipe uma vez quando fala alguém que a lista ainda não tem", async () => {
	useRPGStore.setState({ activeCampaignId: "mesa" });
	useRollStore
		.getState()
		.setMembers([{ userId: "mestra", role: "owner", handle: null }]);
	rpc.mockResolvedValue({
		data: [
			{ user_id: "mestra", role: "owner" },
			{ user_id: "lia", role: "viewer" },
		],
	});
	expect(hearsMember("mesa", "mestra")).toBe(true);
	expect(rpc).not.toHaveBeenCalled();
	expect(hearsMember("mesa", "lia")).toBe(false);
	expect(hearsMember("mesa", "lia")).toBe(false);
	expect(rpc).toHaveBeenCalledTimes(1);
	await vi.waitFor(() => expect(hearsMember("mesa", "lia")).toBe(true));
	expect(hearsMember("mesa", "quem-saiu")).toBe(false);
	expect(rpc).toHaveBeenCalledTimes(1);
});
