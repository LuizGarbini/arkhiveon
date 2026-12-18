// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { subscribePassageRequests } from "@/lib/vtt/passage-requests";
import { useRollInAir } from "@/lib/vtt/roll-reveal";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { useVTTSaveRequests } from "./use-vtt-save-requests";

const client = vi.hoisted(() => ({
	channel: vi.fn(),
	removeChannel: vi.fn(),
	from: vi.fn(),
}));
vi.mock("@/lib/supabase", () => ({ getSupabase: () => client }));
afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

it("reabre os pedidos na mesma cena enquanto a primeira conexão ainda está fechando", () => {
	const topics = new Set<string>();
	client.channel.mockImplementation((name: string) => {
		if (topics.has(name)) throw new Error("Canal já inscrito");
		topics.add(name);
		return {
			on: vi.fn().mockReturnThis(),
			subscribe: vi.fn().mockReturnThis(),
		};
	});
	client.removeChannel.mockImplementation(() => new Promise(() => {}));
	client.from.mockImplementation(() => ({
		select: vi.fn().mockReturnThis(),
		eq: vi.fn().mockReturnThis(),
		gt: vi.fn().mockReturnThis(),
		order: vi.fn().mockReturnThis(),
		limit: vi.fn().mockResolvedValue({ data: [] }),
	}));
	for (let i = 0; i < 2; i++) {
		const stop = subscribePassageRequests("cripta", vi.fn());
		const screen = renderHook(() => useVTTSaveRequests("cripta"));
		stop();
		screen.unmount();
	}
	expect(topics.size).toBe(4);
	expect(client.removeChannel).toHaveBeenCalledTimes(4);
});

it("mantém a concentração pendente fora do histórico sem repetir pedidos do mesmo instante", async () => {
	const latest = Array.from({ length: 100 }, (_, i) => ({
		id: String(i),
		created_at: "2026-12-15T10:00:00Z",
		total: i === 99 ? null : 12,
	}));
	const pending = { ...latest[99], id: "concentracao", total: null };
	const query = {
		select: vi.fn().mockReturnThis(),
		eq: vi.fn().mockReturnThis(),
		is: vi.fn().mockReturnThis(),
		lte: vi.fn().mockReturnThis(),
		order: vi.fn().mockReturnThis(),
		limit: vi
			.fn()
			.mockResolvedValueOnce({ data: latest })
			.mockResolvedValueOnce({ data: [latest[99], pending] }),
	};
	client.from.mockReturnValue(query);
	client.channel.mockReturnValue({
		on: vi.fn().mockReturnThis(),
		subscribe: vi.fn().mockReturnThis(),
	});
	const { result } = renderHook(() => useVTTSaveRequests("cripta"));
	await waitFor(() => expect(result.current.requests).toHaveLength(101));
	expect(query.is).toHaveBeenCalledWith("total", null);
	expect(query.lte).toHaveBeenCalledWith("created_at", latest[99].created_at);
	expect(result.current.requests.at(-1)?.id).toBe("concentracao");
});

it("só o evento ao vivo vira aviso: releitura e reconexão ficam em silêncio", async () => {
	const answered = {
		id: "pedido",
		scene_id: "cripta",
		token_id: "goblin",
		dc: 14,
		total: 9,
		roll_id: null,
		cancelled: false,
		created_at: "2026-12-15T10:00:00Z",
	};
	useVTTStore.setState({
		activeSceneId: "cripta",
		tokenOutcomes: [],
		seenTokenOutcomes: [],
	});
	let rows = [{ ...answered, total: null as number | null }];
	client.from.mockImplementation(() => ({
		select: vi.fn().mockReturnThis(),
		eq: vi.fn().mockReturnThis(),
		order: vi.fn().mockReturnThis(),
		limit: vi.fn(async () => ({ data: rows })),
	}));
	let receive: (payload: unknown) => void = () => {};
	let status: () => void = () => {};
	const channel = {
		on: vi.fn((_type, _filter, next) => {
			receive = next;
			return channel;
		}),
		subscribe: vi.fn((next) => {
			status = next;
			return channel;
		}),
	};
	client.channel.mockReturnValue(channel);
	const { result } = renderHook(() => useVTTSaveRequests("cripta"));
	await waitFor(() => expect(result.current.requests).toHaveLength(1));

	rows = [answered];
	status();
	await waitFor(() => expect(result.current.requests[0].total).toBe(9));
	expect(useVTTStore.getState().tokenOutcomes).toEqual([]);

	receive({ eventType: "UPDATE", new: { ...answered, id: "outro" } });
	expect(useVTTStore.getState().tokenOutcomes).toMatchObject([
		{ tokenId: "goblin", verdict: "failed" },
	]);
});

it("a resposta que chega na releitura espera o dado, e a antiga não", async () => {
	const row = (id: string, total: number | null) => ({
		id,
		total,
		roll_id: total === null ? null : `dado-${id}`,
		created_at: "2026-12-16T20:00:00Z",
	});
	let rows = [row("nova", null), row("velha", 12)];
	client.from.mockImplementation(() => ({
		select: vi.fn().mockReturnThis(),
		eq: vi.fn().mockReturnThis(),
		order: vi.fn().mockReturnThis(),
		limit: vi.fn(async () => ({ data: rows })),
	}));
	client.channel.mockReturnValue({
		on: vi.fn().mockReturnThis(),
		subscribe: vi.fn().mockReturnThis(),
	});
	const { result } = renderHook(() => ({
		saves: useVTTSaveRequests("cripta"),
		nova: useRollInAir("dado-nova"),
		velha: useRollInAir("dado-velha"),
	}));
	await waitFor(() => expect(result.current.saves.requests).toHaveLength(2));
	expect(result.current.velha).toBe(false);

	rows = [row("nova", 19), row("velha", 12)];
	await act(() => result.current.saves.refresh());
	expect(result.current.saves.requests[0].total).toBe(19);
	expect(result.current.nova).toBe(true);
	expect(result.current.velha).toBe(false);
});
