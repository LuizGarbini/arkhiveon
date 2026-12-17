import { beforeEach, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase", () => ({
	getSupabase: () => ({ rpc: server.rpc }),
}));

import { useRPGStore } from "@/lib/store";
import { characterDefaults } from "@/lib/store/character-slice";
import { changeTokenHp, undoTokenHp } from "./hp-change";

const token = {
	id: "peca",
	characterId: "odila",
	hasIndependentSheet: false,
	hpCurrent: null,
	hpMax: null,
	tempHp: 0,
};
const odila = () => useRPGStore.getState().characters[0];
const ask = (write = vi.fn()) =>
	changeTokenHp({
		token,
		delta: -5,
		eventId: "pedido",
		canWriteTemp: true,
		write,
	});

beforeEach(() => {
	server.rpc.mockReset();
	useRPGStore.setState({
		characters: [
			{
				...characterDefaults,
				id: "odila",
				system: "dnd5e",
				createdAt: 0,
				health: 24,
				healthMax: 24,
				deathSaves: { successes: 0, failures: 2 },
			},
		],
	});
});

it("manda a diferença e fica com o valor do banco, não com a conta da tela", async () => {
	server.rpc.mockResolvedValue({
		data: {
			current: 14,
			max: 24,
			temp: 0,
			before: { current: 19, temp: 0 },
		},
		error: null,
	});
	const change = await ask();
	expect(server.rpc).toHaveBeenCalledWith("change_hp", {
		p_event_id: "pedido",
		p_delta: -5,
		p_token_id: "peca",
		p_character_id: "odila",
	});
	expect(odila().health).toBe(14);
	expect(change.before.current).toBe(19);
});

it("se a resposta se perde, repete com o mesmo id", async () => {
	server.rpc
		.mockResolvedValueOnce({
			data: null,
			error: { code: "", message: "Failed to fetch" },
		})
		.mockResolvedValueOnce({
			data: { current: 19, temp: 0, before: { current: 24, temp: 0 } },
			error: null,
		});
	await ask();
	expect(server.rpc.mock.calls.map(([, args]) => args.p_event_id)).toEqual([
		"pedido",
		"pedido",
	]);
	expect(odila().health).toBe(19);
});

it("sem a migração, grava o valor final pelo caminho antigo", async () => {
	server.rpc.mockResolvedValue({ data: null, error: { code: "PGRST202" } });
	const write = vi.fn().mockResolvedValue(true);
	expect(await ask(write)).toMatchObject({ legacy: true });
	expect(write).toHaveBeenCalledWith({ current: 19 }, expect.anything());
});

it("recusa do banco não muda a tela", async () => {
	server.rpc.mockResolvedValue({
		data: null,
		error: { code: "42501", message: "Você não pode alterar os PV." },
	});
	await expect(ask()).rejects.toMatchObject({ code: "42501" });
	expect(odila().health).toBe(24);
});

it("recuperar PV zera as salvaguardas também na tela", async () => {
	useRPGStore.setState({ characters: [{ ...odila(), health: 0 }] });
	server.rpc.mockResolvedValue({
		data: { current: 3, temp: 0, before: { current: 0, temp: 0 } },
		error: null,
	});
	await ask();
	expect(odila().deathSaves).toEqual({ successes: 0, failures: 0 });
});

it("desfazer recusado porque alguém mexeu depois devolve falso", async () => {
	server.rpc.mockResolvedValue({ data: null, error: { code: "23514" } });
	expect(await undoTokenHp(token, "pedido")).toBe(false);
	expect(odila().health).toBe(24);
});

it("dano em 0 PV e o desfazer trazem do banco as marcas contra a morte", async () => {
	useRPGStore.setState({ characters: [{ ...odila(), health: 0 }] });
	server.rpc.mockResolvedValueOnce({
		data: {
			current: 0,
			temp: 0,
			before: { current: 0, temp: 0 },
			deathSaves: { successes: 0, failures: 3 },
		},
		error: null,
	});
	await ask();
	expect(odila().deathSaves).toEqual({ successes: 0, failures: 3 });
	server.rpc.mockResolvedValueOnce({
		data: { current: 0, temp: 0, deathSaves: { successes: 0, failures: 2 } },
		error: null,
	});
	expect(await undoTokenHp(token, "pedido")).toBe(true);
	expect(odila().deathSaves).toEqual({ successes: 0, failures: 2 });
});
