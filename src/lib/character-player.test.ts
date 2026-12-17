import { beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("./supabase", () => ({ getSupabase: () => api }));

import { assignCharacterPlayer } from "./character-player";
import { useRPGStore } from "./store";
import type { Character } from "./store/types";

const owner = () => useRPGStore.getState().characters[0].createdBy;

beforeEach(() => {
	api.rpc.mockReset();
	api.from.mockReset();
	useRPGStore.setState({
		characters: [{ id: "lia", createdBy: "antigo" } as Character],
	});
});

it("troca ficha e peças num pedido só", async () => {
	api.rpc.mockResolvedValue({ error: null });
	await assignCharacterPlayer("lia", "novo", "mestre");
	expect(api.rpc).toHaveBeenCalledExactlyOnceWith("assign_character_player", {
		p_character_id: "lia",
		p_player_id: "novo",
	});
	expect(api.from).not.toHaveBeenCalled();
	expect(owner()).toBe("novo");
});

it("recusa do servidor não muda nada na tela", async () => {
	api.rpc.mockResolvedValue({
		error: { code: "PT409", message: "Esta pessoa não está na campanha." },
	});
	await expect(assignCharacterPlayer("lia", "novo", "mestre")).rejects.toThrow(
		"Esta pessoa não está na campanha.",
	);
	expect(api.from).not.toHaveBeenCalled();
	expect(owner()).toBe("antigo");
});

it("sem a função no servidor, uma peça que falha impede a troca da ficha", async () => {
	api.rpc.mockResolvedValue({ error: { code: "PGRST202" } });
	const sheetUpdate = vi.fn();
	api.from.mockImplementation((table: string) =>
		table === "characters"
			? {
					select: () => ({
						eq: () => ({
							single: async () => ({
								data: { created_by: "antigo" },
								error: null,
							}),
						}),
					}),
					update: sheetUpdate,
				}
			: {
					select: () => ({
						eq: () => ({
							contains: async () => ({
								data: [{ id: "t1", controlled_by: ["antigo", "outro"] }],
								error: null,
							}),
						}),
					}),
					update: (patch: unknown) => ({
						eq: async () => {
							expect(patch).toEqual({ controlled_by: ["outro"] });
							return { error: { message: "caiu" } };
						},
					}),
				},
	);
	await expect(assignCharacterPlayer("lia", "novo", "mestre")).rejects.toThrow(
		"Não foi possível trocar quem joga com este personagem.",
	);
	expect(sheetUpdate).not.toHaveBeenCalled();
	expect(owner()).toBe("antigo");
});
