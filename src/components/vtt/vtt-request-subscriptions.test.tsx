// @vitest-environment jsdom
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { subscribePassageRequests } from "@/lib/vtt/passage-requests";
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
