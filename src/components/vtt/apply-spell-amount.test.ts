import { beforeEach, expect, it, vi } from "vitest";
import { getSupabase } from "@/lib/supabase";
import type { VTTToken } from "@/lib/vtt/types";
import { applySpellAmount } from "./apply-spell-amount";

vi.mock("@/lib/supabase", async (original) => ({
	...(await original<typeof import("@/lib/supabase")>()),
	getSupabase: vi.fn(),
}));
beforeEach(() => {
	vi.mocked(getSupabase).mockReturnValue(null);
});

const token = (id: string, hpCurrent: number, tempHp = 0) =>
	({
		id,
		name: id,
		characterId: null,
		hasIndependentSheet: false,
		hpCurrent,
		hpMax: 20,
		tempHp,
	}) as unknown as VTTToken;

it("retoma de onde parou quando a rede cai entre a vida temporária e o PV", async () => {
	let board = [token("a", 20), token("b", 20, 5)];
	let online = true;
	const write = vi.fn(async (id: string, patch: Partial<VTTToken>) => {
		if (id === "b" && patch.hpCurrent !== undefined && !online) return false;
		board = board.map((item) =>
			item.id === id ? { ...item, ...patch } : item,
		);
		return true;
	});
	const left = new Map<string, number>();
	const events = new Map<string, string>();
	const run = () =>
		applySpellAmount({ delta: -8, targets: board, left, events, write });

	online = false;
	expect(await run()).toMatch(/PV de b/);
	expect(board.map((t) => [t.hpCurrent, t.tempHp])).toEqual([
		[12, 0],
		[20, 0],
	]);
	online = true;
	expect(await run()).toBeNull();
	// 8 de dano: 5 na vida temporária e 3 no PV. Quem já recebeu fica como está.
	expect(board.map((t) => [t.hpCurrent, t.tempHp])).toEqual([
		[12, 0],
		[17, 0],
	]);
});

it("não gasta o PV se a vida temporária não foi salva", async () => {
	const write = vi.fn(async () => false);
	const result = await applySpellAmount({
		delta: -8,
		targets: [token("a", 20, 5)],
		left: new Map(),
		events: new Map(),
		write,
	});
	expect(result).toMatch(/PV de a/);
	expect(write).toHaveBeenCalledTimes(1);
});

it("manda a diferença ao banco e repete com o mesmo id", async () => {
	let online = false;
	const rpc = vi.fn(async (_name: string, _args: Record<string, unknown>) =>
		online
			? {
					data: { current: 4, temp: 0, before: { current: 12, temp: 0 } },
					error: null,
				}
			: { data: null, error: { code: "57014" } },
	);
	vi.mocked(getSupabase).mockReturnValue({ rpc } as unknown as ReturnType<
		typeof getSupabase
	>);
	const write = vi.fn(async () => true);
	const args = {
		delta: -8,
		targets: [token("a", 20)],
		left: new Map<string, number>(),
		events: new Map<string, string>(),
		write,
	};
	expect(await applySpellAmount(args)).toMatch(/PV de a/);
	online = true;
	expect(await applySpellAmount(args)).toBeNull();
	expect(rpc.mock.calls[1][1]).toEqual(rpc.mock.calls[0][1]);
	expect(rpc.mock.calls[0][1]).toMatchObject({ p_delta: -8, p_token_id: "a" });
	expect(write).not.toHaveBeenCalled();
});
