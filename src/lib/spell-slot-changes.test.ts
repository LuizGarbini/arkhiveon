import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/supabase", async (original) => ({
	...(await original<typeof import("@/lib/supabase")>()),
	getSupabase: () => ({ rpc }),
}));

import {
	castSpell,
	changeSpellSlots,
	takeLongRest,
	undoLongRest,
} from "./spell-slot-changes";
import { useRPGStore } from "./store";
import type { Character } from "./store/types";

const owner = { characterId: "ficha" };
const slots = (used: number) => ({ slots: { "1": { total: 4, used } } });
const cast = {
	spellLevel: 1,
	slot: "1",
	sceneId: "cena",
	casterTokenId: "maga",
	targetTokenIds: ["ogro"],
	spellKey: "dnd5e.0013-190",
	share: true,
};
const used = () =>
	useRPGStore.getState().characters[0]?.spellSlotsState?.slots["1"]?.used;

beforeEach(() => {
	rpc.mockReset();
	useRPGStore.setState({
		characters: [
			{
				id: "ficha",
				name: "Maga",
				spellSlotsState: slots(1),
			} as unknown as Character,
		],
	});
});

describe("espaços de magia pelo servidor", () => {
	it("manda a intenção, nunca o estado, e mostra o que o servidor devolveu", async () => {
		// Outro aparelho já tinha gasto dois: vale a conta do banco.
		rpc.mockResolvedValue({
			data: { replayed: false, spellSlotsState: slots(4) },
			error: null,
		});
		const sending = castSpell("id-1", owner, cast, false);
		expect(used()).toBe(1);
		expect(await sending).toEqual({ ok: true, replayed: false });
		expect(used()).toBe(4);
		expect(rpc).toHaveBeenCalledWith(
			"cast_vtt_spell",
			expect.objectContaining({
				p_event_id: "id-1",
				p_slot: "1",
				p_character_id: "ficha",
				p_target_token_ids: ["ogro"],
			}),
		);
	});

	it("recusa do saldo não gasta na tela e não pede repetição", async () => {
		rpc.mockResolvedValue({
			data: null,
			error: { code: "23514", message: "Esse espaço de magia já foi gasto." },
		});
		expect(await castSpell("id-2", owner, cast, false)).toEqual({
			ok: false,
			message: "Esse espaço de magia já foi gasto.",
			uncertain: false,
		});
		expect(used()).toBe(1);
	});

	it("queda da rede é incerta: quem chama repete o mesmo id", async () => {
		rpc.mockResolvedValue({
			data: null,
			error: { code: "", message: "TypeError: Failed to fetch" },
		});
		expect(await castSpell("id-3", owner, cast, false)).toMatchObject({
			ok: false,
			uncertain: true,
		});
		expect(used()).toBe(1);
	});

	it("banco sem a migração: cai no caminho antigo", async () => {
		rpc
			.mockResolvedValueOnce({ data: null, error: { code: "PGRST202" } })
			.mockResolvedValueOnce({ data: {}, error: null });
		expect(await castSpell("id-4", owner, cast, false)).toMatchObject({
			ok: true,
		});
		expect(rpc).toHaveBeenLastCalledWith("set_character_resources", {
			p_character_id: "ficha",
			p_changes: { spellSlotsState: slots(2) },
		});
		expect(used()).toBe(2);
	});

	it("dois toques seguidos saem em ordem e cada um tem seu pedido", async () => {
		rpc
			.mockResolvedValueOnce({
				data: { replayed: false, spellSlotsState: slots(2) },
				error: null,
			})
			.mockResolvedValueOnce({
				data: { replayed: false, spellSlotsState: slots(3) },
				error: null,
			});
		await Promise.all(
			["a", "b"].map((id) =>
				changeSpellSlots(id, owner, { action: "spend", slot: "1" }, false),
			),
		);
		expect(rpc.mock.calls.map(([, args]) => args.p_event_id)).toEqual([
			"a",
			"b",
		]);
		expect(used()).toBe(3);
	});

	it("descanso longo aplica dados de vida e salvaguardas do servidor", async () => {
		rpc.mockResolvedValue({
			data: {
				replayed: false,
				spellSlotsState: slots(0),
				hitDiceUsed: 1,
				deathSaves: { successes: 0, failures: 0 },
			},
			error: null,
		});
		await changeSpellSlots(
			"d",
			owner,
			{ action: "long_rest", hitDiceRecovered: 5 },
			false,
		);
		expect(useRPGStore.getState().characters[0]).toMatchObject({
			hitDiceUsed: 1,
			deathSaves: { successes: 0, failures: 0 },
			spellSlotsState: slots(0),
		});
	});
});

describe("descanso longo", () => {
	const sheet = () => useRPGStore.getState().characters[0];
	beforeEach(() =>
		useRPGStore.setState({
			characters: [
				{ ...sheet(), system: "dnd5e", health: 15, healthMax: 21 } as Character,
			],
		}),
	);
	const rested = {
		replayed: false,
		spellSlotsState: slots(0),
		health: 21,
		tempHealth: 0,
	};

	it("PV e espaços voltam juntos, e dá para desfazer", async () => {
		rpc.mockResolvedValue({ data: rested, error: null });
		expect(await takeLongRest("d-1", owner, 1, false)).toEqual({
			ok: true,
			canUndo: true,
			healed: true,
		});
		expect(sheet()).toMatchObject({ health: 21, spellSlotsState: slots(0) });
		rpc.mockResolvedValue({
			data: { spellSlotsState: slots(1), health: 15 },
			error: null,
		});
		expect(await undoLongRest("d-1", owner)).toMatchObject({ ok: true });
		expect(sheet()).toMatchObject({ health: 15, spellSlotsState: slots(1) });
	});

	it("resposta perdida repete o mesmo id uma vez", async () => {
		rpc
			.mockResolvedValueOnce({ data: null, error: { code: "" } })
			.mockResolvedValueOnce({ data: rested, error: null });
		expect(await takeLongRest("d-2", owner, 1, false)).toMatchObject({
			ok: true,
		});
		expect(rpc.mock.calls.map(([, args]) => args.p_event_id)).toEqual([
			"d-2",
			"d-2",
		]);
	});

	it("banco sem a migração: descansa como antes, recupera o PV e não promete desfazer", async () => {
		rpc.mockImplementation(async (name: string) =>
			name === "take_long_rest"
				? { data: null, error: { code: "PGRST202" } }
				: name === "set_character_hp"
					? { data: { health: 21, healthMax: 21 }, error: null }
					: {
							data: { replayed: false, spellSlotsState: slots(0) },
							error: null,
						},
		);
		expect(await takeLongRest("d-3", owner, 1, false)).toEqual({
			ok: true,
			canUndo: false,
			healed: true,
		});
		expect(sheet().health).toBe(21);
	});

	it("ficha que mudou depois não é desfeita", async () => {
		rpc.mockResolvedValue({
			data: null,
			error: { code: "23514", message: "A ficha mudou depois do descanso." },
		});
		expect(await undoLongRest("d-1", owner)).toMatchObject({
			ok: false,
			message: "A ficha mudou depois do descanso.",
		});
		expect(sheet().health).toBe(15);
	});
});
