import { expect, it, vi } from "vitest";
import type { VTTToken } from "@/lib/vtt/types";
import { applySpellAmount } from "./apply-spell-amount";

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
	const run = () =>
		applySpellAmount({ delta: -8, targets: board, left, write });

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
		write,
	});
	expect(result).toMatch(/PV de a/);
	expect(write).toHaveBeenCalledTimes(1);
});
