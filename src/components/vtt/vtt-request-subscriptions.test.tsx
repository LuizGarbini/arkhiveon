// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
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
