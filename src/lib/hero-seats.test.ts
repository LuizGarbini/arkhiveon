import { beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("./supabase", () => ({ getSupabase: () => api }));

import { claimOpenSeat, heroOf, isOpenSeat, openSeats } from "./hero-seats";
import { useRPGStore } from "./store";
import type { Character } from "./store/types";

const sheet = (id: string, createdBy: string, seat?: "open") =>
	({ id, createdBy, ...(seat && { seat }) }) as Character;

beforeEach(() => {
	api.rpc.mockReset();
	useRPGStore.setState({
		characters: [
			sheet("marta", "mestre", "open"),
			sheet("vilao", "mestre"),
			sheet("lia", "bento"),
		],
	});
});

it("vaga aberta é ficha marcada que ainda é do mestre", () => {
	const { characters } = useRPGStore.getState();
	expect(openSeats(characters, "mestre").map(({ id }) => id)).toEqual([
		"marta",
	]);
	expect(openSeats(characters, undefined)).toEqual([]);
	expect(isOpenSeat(sheet("x", "bento", "open"), "mestre")).toBe(false);
	expect(heroOf(characters, "bento")?.id).toBe("lia");
	expect(heroOf(characters, "odila")).toBeUndefined();
});

it("pegar a vaga passa a ficha e apaga a marca", async () => {
	api.rpc.mockResolvedValue({ error: null });
	await claimOpenSeat("marta", "odila");
	expect(api.rpc).toHaveBeenCalledExactlyOnceWith("claim_open_seat", {
		p_character_id: "marta",
	});
	const marta = useRPGStore
		.getState()
		.characters.find(({ id }) => id === "marta");
	expect(marta?.createdBy).toBe("odila");
	expect(marta && "seat" in marta).toBe(false);
});

it("recusa do servidor mostra o motivo e não muda nada", async () => {
	api.rpc.mockResolvedValue({
		error: { code: "PT409", message: "Outra pessoa já escolheu este herói." },
	});
	await expect(claimOpenSeat("marta", "odila")).rejects.toThrow(
		"Outra pessoa já escolheu este herói.",
	);
	expect(useRPGStore.getState().characters[0].createdBy).toBe("mestre");
});

it("erro inesperado vira um pedido para tentar de novo", async () => {
	api.rpc.mockResolvedValue({
		error: { code: "08006", message: "connection reset" },
	});
	await expect(claimOpenSeat("marta", "odila")).rejects.toThrow(
		"Não foi possível pegar este herói. Tente de novo.",
	);
});
