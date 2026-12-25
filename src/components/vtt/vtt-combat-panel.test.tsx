// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Json } from "@/lib/database.types";
import { characterDefaults, useRPGStore } from "@/lib/store";
import type { Character } from "@/lib/store/types";
import type { VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";

type CombatRow = {
	id: string;
	scene_id: string;
	token_id: string;
	initiative: number | null;
	dex: number | null;
	sort_key: number;
};

const db = vi.hoisted(() => ({
	combatants: [] as CombatRow[],
	round: null as number | null,
	turnId: null as string | null,
	combatantError: null as { code: string; message: string } | null,
	sceneError: null as { code: string; message: string } | null,
	failWrites: false,
	zeroRows: false,
	inserts: 0,
	updates: 0,
	upserts: 0,
	upsertedIds: [] as string[],
	removals: [] as string[],
	initiativeRolls: [] as {
		token_id: string;
		modifier: number;
		dex: number | null;
	}[],
	sceneUpdates: 0,
	sceneFilters: [] as [string, string | number | null][],
	selects: 0,
	lastScenePatch: null as null | {
		combat_round?: number | null;
		combat_turn_id?: string | null;
	},
	onStatus: null as null | ((status: string) => void),
	onCombatant: null as
		| null
		| ((payload: { eventType: string; new: CombatRow }) => void),
	onTurn: null as
		| null
		| ((payload: {
				new: { combat_round: number; combat_turn_id: string };
		  }) => void),
	deferRealtime: false,
	gate: null as null | Promise<void>,
}));

const finish = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());

vi.mock("@/components/ui/toast", () => ({ showToast: toast }));
vi.mock("@/lib/supabase", () => ({
	getSupabase: () => ({
		rpc: async (
			name: string,
			args: {
				p_combatant_id: string;
				p_scene_id: string;
				p_tokens: typeof db.initiativeRolls;
			},
		) => {
			if (name === "vtt_player_end_turn") return finish(args);
			if (name === "vtt_roll_initiative" && args.p_scene_id === "scene-1") {
				db.initiativeRolls = args.p_tokens;
				return {
					data: args.p_tokens.map(({ token_id, modifier, dex }, index) =>
						row(`rolled-${token_id}`, token_id, 11 + modifier, dex, index + 1),
					),
					error: null,
				};
			}
			if (name !== "vtt_remove_combatant" || args.p_scene_id !== "scene-1")
				throw new Error("RPC inesperada");
			db.removals.push(args.p_combatant_id);
			if (db.failWrites)
				return { data: null, error: { message: "permission denied" } };
			return { data: [{ round: db.round, turn_id: db.turnId }], error: null };
		},
		from: (table: string) => {
			if (table === "vtt_combatants") {
				return {
					select: () => ({
						eq: async () => {
							db.selects += 1;
							const snapshot = {
								data: db.combatantError ? null : db.combatants,
								error: db.combatantError,
							};
							if (db.gate) await db.gate;
							return snapshot;
						},
					}),
					insert: (rows: { id: string }[]) => ({
						select: async () => {
							db.inserts += 1;
							if (db.failWrites) {
								return {
									data: null,
									error: { code: "42501", message: "permission denied" },
								};
							}
							if (db.zeroRows) return { data: [], error: null };
							return { data: rows.map((row) => ({ id: row.id })), error: null };
						},
					}),
					update: () => ({
						eq: () => ({
							select: async () => {
								db.updates += 1;
								if (db.failWrites) {
									return {
										data: null,
										error: { code: "42501", message: "permission denied" },
									};
								}
								if (db.zeroRows) return { data: [], error: null };
								return { data: [{ id: "ok" }], error: null };
							},
						}),
					}),
					upsert: (rows: { id: string }[]) => ({
						select: async () => {
							db.upserts += 1;
							db.upsertedIds = rows.map(({ id }) => id);
							if (db.failWrites) {
								return {
									data: null,
									error: { code: "42501", message: "permission denied" },
								};
							}
							return {
								data: rows.map(() => ({ id: "ok" })),
								error: null,
							};
						},
					}),
				};
			}
			return {
				select: () => ({
					eq: () => ({
						maybeSingle: async () => {
							db.selects += 1;
							const snapshot = {
								data: db.sceneError
									? null
									: {
											combat_round: db.round,
											combat_turn_id: db.turnId,
										},
								error: db.sceneError,
							};
							if (db.gate) await db.gate;
							return snapshot;
						},
					}),
				}),
				update: (patch: {
					combat_round?: number | null;
					combat_turn_id?: string | null;
				}) => {
					const filter = (column: string, value: string | number | null) => {
						db.sceneFilters.push([column, value]);
						return query;
					};
					const query = {
						eq: filter,
						is: filter,
						select: async () => {
							db.sceneUpdates += 1;
							db.lastScenePatch = patch;
							if (db.failWrites) {
								return {
									data: null,
									error: { code: "42501", message: "permission denied" },
								};
							}
							if (db.zeroRows) return { data: [], error: null };
							return { data: [{ id: "scene-1" }], error: null };
						},
					};
					return query;
				},
			};
		},
		channel: () => {
			const channel = {
				on: (
					_kind: string,
					{ table }: { table?: string },
					callback: NonNullable<typeof db.onTurn | typeof db.onCombatant>,
				) => {
					if (table === "vtt_scenes") db.onTurn = callback as typeof db.onTurn;
					if (table === "vtt_combatants")
						db.onCombatant = callback as typeof db.onCombatant;
					return channel;
				},
				subscribe: (cb?: (status: string) => void) => {
					db.onStatus = cb ?? null;
					if (!db.deferRealtime) cb?.("SUBSCRIBED");
					return channel;
				},
			};
			return channel;
		},
		removeChannel: () => Promise.resolve("ok"),
	}),
}));

import {
	selectOrderedCombatants,
	useCombatStore,
} from "@/lib/vtt/combat-store";
import {
	type CombatPanelProps,
	VTTCombatPanel as Panel,
	VTTCombatSync,
} from "./vtt-combat-panel";
import { VTTPlanTurn } from "./vtt-plan-turn";
import { VTTToolbar } from "./vtt-toolbar";

function VTTCombatPanel(props: Partial<CombatPanelProps>) {
	return (
		<>
			<VTTCombatSync />
			<Panel canSeeToken={() => true} {...props} />
		</>
	);
}
const token = (
	partial: Partial<VTTToken> & Pick<VTTToken, "id" | "name">,
): VTTToken => ({
	sceneId: "scene-1",
	layer: "token",
	x: 100,
	y: 100,
	sizeCells: 1,
	rotation: 0,
	elevation: 0,
	conditions: [],
	auras: [],
	visionRange: 6,
	isLocked: false,
	isHidden: false,
	controlledBy: [],
	...partial,
});

const character = (
	id: string,
	initiative: number,
	dexterity: number,
): Character =>
	({
		...characterDefaults,
		id,
		createdAt: 0,
		characterName: id,
		initiative,
		dexterity,
	}) as Character;

const row = (
	id: string,
	tokenId: string,
	initiative: number | null,
	dex: number | null,
	sortKey: number,
): CombatRow => ({
	id,
	scene_id: "scene-1",
	token_id: tokenId,
	initiative,
	dex,
	sort_key: sortKey,
});

function resetDb() {
	db.combatants = [];
	db.round = null;
	db.turnId = null;
	db.combatantError = null;
	db.sceneError = null;
	db.failWrites = false;
	db.zeroRows = false;
	db.inserts = 0;
	db.updates = 0;
	db.upserts = 0;
	db.upsertedIds = [];
	db.removals = [];
	db.initiativeRolls = [];
	db.sceneUpdates = 0;
	db.sceneFilters = [];
	db.selects = 0;
	db.lastScenePatch = null;
	db.onStatus = null;
	db.onCombatant = null;
	db.onTurn = null;
	db.deferRealtime = false;
	db.gate = null;
}

function settle() {
	return act(async () => {});
}

beforeEach(() => {
	resetDb();
	toast.mockReset();
	finish.mockReset();
	useCombatStore.setState({
		sceneId: null,
		combatants: [],
		round: null,
		turnId: null,
		status: "idle",
		panelOpen: true,
		followTurns: false,
		busy: false,
	});
	useVTTStore.setState({
		isGM: true,
		activeSceneId: "scene-1",
		tokens: [],
		selectedTokenIds: [],
		tokenSheets: {},
		activeTool: "select",
		showRosterDrawer: false,
	});
	useRPGStore.setState({ characters: [] });
	window.matchMedia = ((query: string) => ({
		matches: false,
		media: query,
		addEventListener: () => {},
		removeEventListener: () => {},
		addListener: () => {},
		removeListener: () => {},
		dispatchEvent: () => false,
		onchange: null,
	})) as unknown as typeof window.matchMedia;
});

afterEach(() => {
	cleanup();
});

describe("painel de combate", () => {
	it("mostra a todos de quem é a vez, sem revelar quem está escondido", () => {
		const lia = token({
			id: "lia",
			name: "Lia",
			characterId: "ficha",
			hpCurrent: 8,
			hpMax: 10,
		});
		const goblin = token({
			id: "goblin",
			name: "Goblin",
			hpCurrent: 0,
			hpMax: 7,
		});
		const lobo = token({ id: "lobo", name: "Lobo", hpCurrent: 5, hpMax: 5 });
		const rows = [lia, goblin, lobo].map(({ id }, index) => ({
			id: `c-${id}`,
			tokenId: id,
			initiative: 20 - index,
			dex: null,
			sortKey: index,
		}));
		useVTTStore.setState({
			isGM: false,
			activeSceneId: "scene-1",
			tokens: [lia, goblin, lobo],
		});
		useCombatStore.setState({
			sceneId: "scene-1",
			status: "ready",
			combatants: rows,
			round: 2,
			turnId: "c-lia",
			combatId: "luta",
			panelOpen: false,
		});
		const onLocate = vi.fn();
		const props = {
			scene: { id: "scene-1", isActive: true },
			tokens: [lia, goblin, lobo],
			stamp: "",
			userId: "outro",
			characterOwners: [{ id: "ficha", userId: "jogador" }],
			onLocate,
		};
		const all = new Set(["lia", "goblin", "lobo"]);
		const { rerender } = render(<VTTPlanTurn {...props} visibleIds={all} />);
		expect(screen.getByText("Vez de Lia")).toBeTruthy();
		// O goblin caiu: quem vem depois é o lobo.
		expect(screen.getByText("Rodada 2 · depois Lobo")).toBeTruthy();
		expect(screen.queryByText("Encerrar turno")).toBeNull();
		fireEvent.click(
			screen.getByRole("button", { name: "Localizar Lia na planta" }),
		);
		expect(onLocate).toHaveBeenCalledWith(lia);

		rerender(<VTTPlanTurn {...props} visibleIds={all} userId="jogador" />);
		expect(screen.getByText("Sua vez")).toBeTruthy();

		rerender(<VTTPlanTurn {...props} visibleIds={new Set(["goblin"])} />);
		expect(screen.getByText("Vez do mestre")).toBeTruthy();
		expect(screen.queryByText(/Lia|Lobo/)).toBeNull();

		fireEvent.click(screen.getByRole("button", { name: "Ordem" }));
		expect(useCombatStore.getState().panelOpen).toBe(true);
	});

	it("encerra só o próprio turno na planta e não revela o próximo inimigo oculto", async () => {
		db.round = 2;
		db.turnId = "c-lia";
		db.combatants = [
			row("c-lia", "lia", 18, 14, 0),
			row("c-secreto", "secreto", 12, 10, 1),
		];
		const lia = token({ id: "lia", name: "Lia", controlledBy: ["jogador"] });
		useVTTStore.setState({
			isGM: false,
			isCoGM: false,
			tokens: [lia, token({ id: "secreto", name: "Espectro", isHidden: true })],
		});
		const props = { userId: "jogador", sceneActive: true };
		const { rerender } = render(<VTTCombatPanel {...props} />);
		await screen.findByText("Lia");
		expect(
			screen.getByRole("button", { name: "Fechar combate" }).dataset.vttBack,
		).toBe("");
		const button = () =>
			screen.queryByRole("button", { name: "Encerrar meu turno" });
		expect(button()).toBeNull();
		act(() => useCombatStore.setState({ combatId: "combate" }));
		expect(button()).toBeTruthy();
		rerender(<VTTCombatPanel {...props} in3D />);
		expect(button()).toBeNull();
		rerender(<VTTCombatPanel {...props} sceneActive={false} />);
		expect(button()).toBeNull();
		rerender(<VTTCombatPanel {...props} userId="outro" />);
		expect(button()).toBeNull();
		rerender(<VTTCombatPanel {...props} />);
		finish.mockImplementationOnce(async () => {
			db.turnId = "c-secreto";
			return { data: true, error: null };
		});
		fireEvent.click(screen.getByRole("button", { name: "Encerrar meu turno" }));
		expect(await screen.findByText("Vez do mestre")).toBeTruthy();
		expect(finish).toHaveBeenCalledWith({
			p_scene_id: "scene-1",
			p_combat_id: "combate",
			p_turn_id: "c-lia",
			p_round: 2,
		});
		expect(button()).toBeNull();
		expect(screen.queryByText("Espectro")).toBeNull();
	});
	it("permite seguir turnos na planta sem duplicar o controle da vista 3D", async () => {
		db.round = 1;
		const { rerender } = render(<VTTCombatPanel />);
		const follow = await screen.findByRole("button", { name: "Seguir turnos" });
		expect(follow.getAttribute("aria-pressed")).toBe("false");
		fireEvent.click(follow);
		expect(follow.getAttribute("aria-pressed")).toBe("true");
		rerender(<VTTCombatPanel in3D />);
		expect(screen.queryByRole("button", { name: "Seguir turnos" })).toBeNull();
		expect(useCombatStore.getState().followTurns).toBe(true);
		rerender(<VTTCombatPanel />);
		const restored = screen.getByRole("button", { name: "Seguir turnos" });
		expect(restored.getAttribute("aria-pressed")).toBe("true");
		fireEvent.click(restored);
		expect(useCombatStore.getState().followTurns).toBe(false);
	});

	it("mestre adiciona a ficha (0 vale) e o token sem ficha fica em branco", async () => {
		useRPGStore.setState({
			characters: [character("char-lia", 0, 18)],
		});
		useVTTStore.setState({
			tokens: [
				token({ id: "tok-lia", name: "Lia", characterId: "char-lia" }),
				token({ id: "tok-goblin", name: "Goblin" }),
			],
			selectedTokenIds: ["tok-lia", "tok-goblin"],
		});
		render(<VTTCombatPanel />);
		fireEvent.click(
			await screen.findByRole("button", { name: "Adicionar selecionados" }),
		);
		await waitFor(() => expect(useCombatStore.getState().busy).toBe(false));
		expect(db.inserts).toBe(1);
		expect(toast).not.toHaveBeenCalled();
		const byToken = new Map(
			useCombatStore.getState().combatants.map((c) => [c.tokenId, c]),
		);
		expect(byToken.get("tok-lia")).toMatchObject({ initiative: 0, dex: 18 });
		expect(byToken.get("tok-goblin")).toMatchObject({
			initiative: null,
			dex: null,
		});
		expect(
			(
				screen.getByRole("spinbutton", {
					name: "Iniciativa de Lia",
				}) as HTMLInputElement
			).value,
		).toBe("0");
		expect(
			(
				screen.getByRole("spinbutton", {
					name: "Iniciativa de Goblin",
				}) as HTMLInputElement
			).value,
		).toBe("");
		const ordered = selectOrderedCombatants(useCombatStore.getState());
		expect(selectOrderedCombatants(useCombatStore.getState())).toBe(ordered);
		expect(ordered.map((c) => c.tokenId)).toEqual(["tok-lia", "tok-goblin"]);
	});

	it("rola d20 e adiciona a seleção de uma vez, usando a iniciativa da ficha independente", async () => {
		db.combatants = [row("c-vigia", "tok-vigia", 23, 16, 0)];
		useRPGStore.setState({
			characters: [character("char-lia", 4, 18)],
		});
		useVTTStore.setState({
			tokens: [
				token({ id: "tok-lia", name: "Lia", characterId: "char-lia" }),
				token({
					id: "tok-clone",
					name: "Clone",
					characterId: "char-lia",
					hasIndependentSheet: true,
				}),
				token({ id: "tok-goblin", name: "Goblin" }),
				token({ id: "tok-vigia", name: "Vigia" }),
				token({ id: "tok-mesa", name: "Mesa", layer: "map" }),
			],
			tokenSheets: {
				"tok-clone": {
					token_id: "tok-clone",
					scene_id: "scene-1",
					data: character("tok-clone", -2, 6) as unknown as Json,
					updated_at: "2026-12-11T00:00:00Z",
				},
			},
			selectedTokenIds: [
				"tok-lia",
				"tok-clone",
				"tok-goblin",
				"tok-vigia",
				"tok-mesa",
			],
		});
		render(<VTTCombatPanel />);
		fireEvent.click(
			await screen.findByRole("button", { name: "Rolar d20 e adicionar" }),
		);
		await waitFor(() => expect(useCombatStore.getState().busy).toBe(false));
		expect(db.inserts).toBe(0);
		expect(db.initiativeRolls).toEqual([
			{ token_id: "tok-lia", modifier: 4, dex: 18 },
			{ token_id: "tok-clone", modifier: -2, dex: 6 },
			{ token_id: "tok-goblin", modifier: 0, dex: null },
		]);
		expect(
			selectOrderedCombatants(useCombatStore.getState()).map(
				({ tokenId, initiative, dex }) => [tokenId, initiative, dex],
			),
		).toEqual([
			["tok-vigia", 23, 16],
			["tok-lia", 15, 18],
			["tok-goblin", 11, null],
			["tok-clone", 9, 6],
		]);
	});

	it("em Ordem rola os d20 da Agilidade e fica com o maior mais a perícia", async () => {
		const agent = (id: string, agility: number) =>
			({
				...characterDefaults,
				id,
				createdAt: 1,
				system: "ordem",
				characterName: id,
				systemAttributes: { agility },
				customFields: { pericias: { iniciativa: 5 } },
			}) as Character;
		useRPGStore.setState({
			activeCampaignId: "camp",
			characters: [agent("dante", 3), agent("agatha", 0)],
		});
		useVTTStore.setState({
			tokens: [
				token({ id: "tok-dante", name: "Dante", characterId: "dante" }),
				token({ id: "tok-agatha", name: "Agatha", characterId: "agatha" }),
				token({ id: "tok-goblin", name: "Goblin" }),
			],
			selectedTokenIds: ["tok-dante", "tok-agatha", "tok-goblin"],
		});
		render(<VTTCombatPanel />);
		await screen.findByRole("button", { name: "Rolar d20 e adicionar" });
		const faces = [0.1, 0.8, 0.4, 0.9, 0.2];
		await act(async () => {
			await useCombatStore
				.getState()
				.addSelected("roll", () => faces.shift() ?? 0);
		});
		expect(db.initiativeRolls.map((roll) => roll.token_id)).toEqual([
			"tok-goblin",
		]);
		expect(
			selectOrderedCombatants(useCombatStore.getState()).map(
				({ tokenId, initiative, dex }) => [tokenId, initiative, dex],
			),
		).toEqual([
			["tok-dante", 22, 3],
			["tok-goblin", 11, null],
			["tok-agatha", 10, 0],
		]);
	});

	it("retira o nome, a iniciativa e o retrato sob névoa e os restitui ao revelar", async () => {
		db.round = 3;
		db.turnId = "c-vigia";
		db.combatants = [row("c-vigia", "vigia", 19, 12, 0)];
		useVTTStore.setState({
			isGM: false,
			tokens: [token({ id: "vigia", name: "Vigia", avatarUrl: "/vigia.png" })],
		});
		const view = render(<VTTCombatPanel canSeeToken={() => true} />);
		await screen.findByRole("listitem", { name: "Vigia" });
		view.rerender(<VTTCombatPanel canSeeToken={() => false} />);
		expect(screen.queryByRole("listitem", { name: "Vigia" })).toBeNull();
		expect(screen.queryByText("19")).toBeNull();
		expect(screen.getByText("Vez do mestre")).toBeTruthy();
		expect(screen.queryByText("Ninguém na ordem.")).toBeNull();
		view.rerender(<VTTCombatPanel canSeeToken={() => true} />);
		expect(screen.getByRole("listitem", { name: "Vigia" })).toBeTruthy();
	});
	it("jogador vê a ordem e a vez do mestre, sem botões de escrita", async () => {
		db.combatants = [
			row("c-lia", "tok-lia", 15, 14, 0),
			row("c-sombra", "tok-sombra", 20, 12, 1),
		];
		db.round = 2;
		db.turnId = "c-sombra";
		useVTTStore.setState({
			isGM: false,
			tokens: [
				token({ id: "tok-lia", name: "Lia" }),
				token({ id: "tok-sombra", name: "Sombra", isHidden: true }),
			],
		});
		render(<VTTCombatPanel />);
		expect(await screen.findByText("Lia")).toBeTruthy();
		expect(screen.queryByText("Sombra")).toBeNull();
		expect(screen.getByText("Vez do mestre")).toBeTruthy();
		expect(screen.getByText("2")).toBeTruthy();
		expect(
			screen.queryByRole("button", { name: "Adicionar selecionados" }),
		).toBeNull();
		expect(
			screen.queryByRole("button", { name: "Iniciar combate" }),
		).toBeNull();
		expect(screen.queryByRole("button", { name: "Anterior" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Próximo" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Encerrar" })).toBeNull();
		expect(screen.queryByRole("button", { name: /Reordenar/ })).toBeNull();
		expect(screen.queryByRole("spinbutton")).toBeNull();
		expect(screen.queryByRole("listitem", { current: true })).toBeNull();
	});

	it("próximo avança a vez e anterior na primeira da rodada 1 não grava", async () => {
		db.combatants = [
			row("c-lia", "tok-lia", 18, 14, 0),
			row("c-nix", "tok-nix", 10, 12, 1),
		];
		db.round = 1;
		db.turnId = "c-lia";
		useVTTStore.setState({
			tokens: [
				token({ id: "tok-lia", name: "Lia" }),
				token({ id: "tok-nix", name: "Nix" }),
			],
		});
		render(<VTTCombatPanel />);
		const previous = await screen.findByRole("button", { name: "Anterior" });
		expect((previous as HTMLButtonElement).disabled).toBe(true);
		fireEvent.click(previous);
		await settle();
		expect(db.sceneUpdates).toBe(0);
		expect(
			screen.getByRole("listitem", { name: "Lia", current: true }),
		).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Próximo" }));
		await waitFor(() => expect(useCombatStore.getState().busy).toBe(false));
		expect(db.sceneUpdates).toBe(1);
		expect(db.lastScenePatch).toMatchObject({
			combat_round: 1,
			combat_turn_id: "c-nix",
		});
		expect(
			screen.getByRole("listitem", { name: "Nix", current: true }),
		).toBeTruthy();
		expect(toast).not.toHaveBeenCalled();
	});

	it("recupera a vez atual quando outro cliente avança antes da gravação", async () => {
		db.combatants = [
			row("lia", "tok-lia", 18, 14, 0),
			row("nix", "tok-nix", 10, 12, 1),
		];
		db.round = 1;
		db.turnId = "lia";
		useVTTStore.setState({
			tokens: [
				token({ id: "tok-lia", name: "Lia" }),
				token({ id: "tok-nix", name: "Nix" }),
			],
		});
		render(<VTTCombatPanel />);
		const next = await screen.findByRole("button", { name: "Próximo" });
		await settle();
		act(() => useCombatStore.setState({ combatId: "encontro" }));
		db.zeroRows = true;
		db.round = 2;
		fireEvent.click(next);
		await waitFor(() => expect(useCombatStore.getState().round).toBe(2));
		expect(useCombatStore.getState().turnId).toBe("lia");
		expect(db.sceneFilters).toEqual([
			["id", "scene-1"],
			["combat_round", 1],
			["combat_turn_id", "lia"],
			["combat_id", "encontro"],
		]);
		expect(toast).not.toHaveBeenCalled();
	});

	it("remove da ordem sem apagar o token e aplica a vez devolvida pelo banco", async () => {
		db.combatants = [
			row("c-lia", "tok-lia", 12, 14, 0),
			row("c-orc", "tok-orc", 10, 10, 1),
		];
		db.round = 1;
		db.turnId = "c-lia";
		useVTTStore.setState({
			tokens: [
				token({ id: "tok-lia", name: "Lia" }),
				token({ id: "tok-orc", name: "Orc" }),
			],
		});
		render(<VTTCombatPanel />);
		const remove = await screen.findByRole("button", {
			name: "Remover Lia da iniciativa",
		});
		db.turnId = "c-orc";
		fireEvent.click(remove);
		await waitFor(() => expect(useCombatStore.getState().busy).toBe(false));
		expect(db.removals).toEqual(["c-lia"]);
		expect(
			screen.queryByRole("spinbutton", { name: "Iniciativa de Lia" }),
		).toBeNull();
		expect(useCombatStore.getState().turnId).toBe("c-orc");
		expect(useVTTStore.getState().tokens.map((t) => t.id)).toEqual([
			"tok-lia",
			"tok-orc",
		]);
	});

	it("restaura a linha e a vez se a remoção falhar", async () => {
		db.combatants = [row("c-lia", "tok-lia", 12, 14, 0)];
		db.round = 1;
		db.turnId = "c-lia";
		useVTTStore.setState({ tokens: [token({ id: "tok-lia", name: "Lia" })] });
		render(<VTTCombatPanel />);
		const remove = await screen.findByRole("button", {
			name: "Remover Lia da iniciativa",
		});
		db.failWrites = true;
		fireEvent.click(remove);
		await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
		expect(useCombatStore.getState().turnId).toBe("c-lia");
		expect(
			screen.getByRole("button", { name: "Remover Lia da iniciativa" }),
		).toBeTruthy();
	});

	it("falha ao salvar desfaz a iniciativa e mostra um toast", async () => {
		db.combatants = [row("c-lia", "tok-lia", 12, 14, 0)];
		db.round = 1;
		db.turnId = "c-lia";
		useVTTStore.setState({
			tokens: [token({ id: "tok-lia", name: "Lia" })],
		});
		render(<VTTCombatPanel />);
		const input = await screen.findByRole("spinbutton", {
			name: "Iniciativa de Lia",
		});
		expect((input as HTMLInputElement).value).toBe("12");
		db.failWrites = true;
		fireEvent.change(input, { target: { value: "18" } });
		fireEvent.blur(input);
		await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
		expect(toast).toHaveBeenCalledWith(
			"error",
			expect.objectContaining({
				title: "Não foi possível salvar o combate",
				description: "A ordem voltou ao que estava.",
			}),
		);
		expect(useCombatStore.getState().combatants[0]?.initiative).toBe(12);
		expect(
			(
				screen.getByRole("spinbutton", {
					name: "Iniciativa de Lia",
				}) as HTMLInputElement
			).value,
		).toBe("12");
		expect(db.updates).toBe(1);
	});

	it("arraste no empate grava a ordem uma vez", async () => {
		db.combatants = [
			row("c-lia", "tok-lia", 12, 14, 0),
			row("c-nix", "tok-nix", 12, 14, 1),
		];
		useVTTStore.setState({
			tokens: [
				token({ id: "tok-lia", name: "Lia" }),
				token({ id: "tok-nix", name: "Nix" }),
			],
		});
		render(<VTTCombatPanel />);
		await screen.findByRole("button", { name: "Reordenar Lia" });
		fireEvent.dragStart(screen.getByRole("button", { name: "Reordenar Lia" }));
		const nix = screen.getByRole("listitem", { name: "Nix" });
		fireEvent.dragOver(nix);
		fireEvent.drop(nix);
		await waitFor(() => expect(useCombatStore.getState().busy).toBe(false));
		expect(db.upserts).toBe(1);
		expect(toast).not.toHaveBeenCalled();
		expect(
			screen
				.getAllByRole("listitem")
				.map((item) => item.getAttribute("aria-label")),
		).toEqual(["Nix", "Lia"]);
	});

	it("desempata pelo menu sem alterar combatentes fora do empate nem a vez atual", async () => {
		db.combatants = [
			row("c-vigia", "tok-vigia", 12, 16, 12),
			row("c-lia", "tok-lia", 12, 14, 15),
			row("c-nix", "tok-nix", 12, 14, 25),
			row("c-bia", "tok-bia", 10, 14, 8),
		];
		db.round = 1;
		db.turnId = "c-lia";
		useVTTStore.setState({
			tokens: [
				token({ id: "tok-vigia", name: "Vigia" }),
				token({ id: "tok-lia", name: "Lia" }),
				token({ id: "tok-nix", name: "Nix" }),
				token({ id: "tok-bia", name: "Bia" }),
			],
		});
		render(<VTTCombatPanel />);
		fireEvent.click(
			await screen.findByRole("button", { name: "Reordenar Nix" }),
		);
		const up = await screen.findByRole("menuitem", { name: "Subir no empate" });
		expect(
			screen.queryByRole("menuitem", { name: "Descer no empate" }),
		).toBeNull();
		fireEvent.click(up);
		await waitFor(() => expect(useCombatStore.getState().busy).toBe(false));
		expect(db.upserts).toBe(1);
		expect(db.upsertedIds).toEqual(["c-nix", "c-lia"]);
		expect(
			screen
				.getAllByRole("listitem")
				.map((item) => item.getAttribute("aria-label")),
		).toEqual(["Vigia", "Nix", "Lia", "Bia"]);
		expect(
			screen
				.getByRole("listitem", { name: "Lia" })
				.getAttribute("aria-current"),
		).toBe("true");
		expect(
			screen.queryByRole("button", { name: "Reordenar Vigia" }),
		).toBeNull();
	});

	it("encerrar pede confirmação e, depois, dá para iniciar de novo", async () => {
		db.combatants = [row("c-lia", "tok-lia", 12, 14, 0)];
		db.round = 1;
		db.turnId = "c-lia";
		useVTTStore.setState({
			tokens: [token({ id: "tok-lia", name: "Lia" })],
		});
		render(<VTTCombatPanel />);
		fireEvent.click(await screen.findByRole("button", { name: "Encerrar" }));
		expect(await screen.findByRole("alertdialog")).toBeTruthy();
		expect(screen.getByText("Encerrar combate?")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Encerrar combate" }));
		await waitFor(() => expect(useCombatStore.getState().round).toBeNull());
		expect(db.lastScenePatch).toMatchObject({
			combat_round: null,
			combat_turn_id: null,
		});
		fireEvent.click(screen.getByRole("button", { name: "Iniciar combate" }));
		await waitFor(() => expect(useCombatStore.getState().round).toBe(1));
		expect(useCombatStore.getState().turnId).toBe("c-lia");
		expect(toast).not.toHaveBeenCalled();
	});

	it("atalho C abre o combate e não fecha com o foco num campo", async () => {
		useCombatStore.setState({ panelOpen: false });
		render(
			<>
				<VTTToolbar />
				<VTTCombatPanel />
				<input aria-label="busca" />
			</>,
		);
		expect(screen.queryByTestId("combat-panel")).toBeNull();
		fireEvent.keyDown(document.body, { key: "c" });
		expect(await screen.findByText("Ninguém na ordem.")).toBeTruthy();
		const input = screen.getByLabelText("busca");
		input.focus();
		fireEvent.keyDown(input, { key: "c" });
		expect(screen.getByTestId("combat-panel")).toBeTruthy();
		input.blur();
		fireEvent.keyDown(document.body, { key: "c" });
		await waitFor(() =>
			expect(screen.queryByTestId("combat-panel")).toBeNull(),
		);
	});

	it("tabela ausente deixa o painel indisponível, sem toast", async () => {
		db.combatantError = {
			code: "PGRST205",
			message:
				"Could not find the table 'public.vtt_combatants' in the schema cache",
		};
		render(<VTTCombatPanel />);
		expect(
			await screen.findByText(
				"O combate chega quando a atualização do banco for aplicada",
			),
		).toBeTruthy();
		expect(
			screen.queryByRole("button", { name: "Adicionar selecionados" }),
		).toBeNull();
		expect(toast).not.toHaveBeenCalled();
	});

	it("o jogador vê a iniciativa prévia de um inimigo assim que ele é revelado", async () => {
		const lia = token({ id: "tok-lia", name: "Lia" });
		const sombra = token({ id: "tok-sombra", name: "Sombra" });
		db.combatants = [row("c-lia", lia.id, 8, 10, 0)];
		useVTTStore.setState({ isGM: false, tokens: [lia] });
		render(<VTTCombatPanel />);
		expect(await screen.findByText(lia.name)).toBeTruthy();
		expect(screen.queryByText(sombra.name)).toBeNull();
		await settle();
		const before = db.selects;

		await act(async () => {
			useVTTStore.setState({ tokens: [{ ...lia, x: 100 }] });
		});
		expect(db.selects).toBe(before);

		db.combatants = [...db.combatants, row("c-sombra", sombra.id, 18, 12, 1)];
		act(() => useVTTStore.setState({ tokens: [lia, sombra] }));
		expect(await screen.findByText(sombra.name)).toBeTruthy();
	});

	it("recupera a vez que mudou entre o primeiro fetch e a assinatura", async () => {
		db.deferRealtime = true;
		db.combatants = [row("c-lia", "tok-lia", 8, 10, 0)];
		useVTTStore.setState({
			isGM: false,
			tokens: [token({ id: "tok-lia", name: "Lia" })],
		});
		render(<VTTCombatPanel />);
		expect(await screen.findByText("Lia")).toBeTruthy();
		expect(useCombatStore.getState().turnId).toBeNull();

		db.turnId = "c-lia";
		db.round = 1;
		act(() => db.onStatus?.("SUBSCRIBED"));
		await waitFor(() => expect(useCombatStore.getState().turnId).toBe("c-lia"));
	});

	it("recupera a vez ao retornar à aba ou à rede sem um novo evento do canal", async () => {
		db.round = 1;
		db.turnId = "c-lia";
		db.combatants = [row("c-lia", "lia", 18, 12, 0)];
		useVTTStore.setState({
			isGM: false,
			tokens: [token({ id: "lia", name: "Lia" })],
		});
		const { unmount } = render(<VTTCombatPanel />);
		await screen.findByText("Lia");
		await settle();
		db.turnId = "oculto";
		await act(async () => {
			document.dispatchEvent(new Event("visibilitychange"));
		});
		expect(screen.getByText("Vez do mestre")).toBeTruthy();
		db.turnId = "c-lia";
		db.round = 2;
		await act(async () => {
			window.dispatchEvent(new Event("online"));
		});
		expect(screen.queryByText("Vez do mestre")).toBeNull();
		expect(useCombatStore.getState().round).toBe(2);
		unmount();
		const reads = db.selects;
		document.dispatchEvent(new Event("visibilitychange"));
		window.dispatchEvent(new Event("online"));
		await settle();
		expect(db.selects).toBe(reads);
	});

	it("carrega com esqueleto e, ao reconectar, busca de novo", async () => {
		let release: (() => void) | undefined;
		db.gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		db.combatants = [row("c-lia", "tok-lia", 8, 10, 0)];
		useVTTStore.setState({
			tokens: [token({ id: "tok-lia", name: "Lia" })],
		});
		render(<VTTCombatPanel />);
		expect(screen.getByLabelText("Carregando combate")).toBeTruthy();
		await act(async () => {
			release?.();
		});
		expect(await screen.findByText("Lia")).toBeTruthy();
		const before = db.selects;
		db.combatants = [
			row("c-lia", "tok-lia", 8, 10, 0),
			row("c-nix", "tok-nix", 4, 10, 1),
		];
		useVTTStore.setState({
			tokens: [
				token({ id: "tok-lia", name: "Lia" }),
				token({ id: "tok-nix", name: "Nix" }),
			],
		});
		act(() => {
			db.onStatus?.("CHANNEL_ERROR");
			db.onStatus?.("SUBSCRIBED");
		});
		await waitFor(() => expect(db.selects).toBeGreaterThan(before));
		expect(await screen.findByText("Nix")).toBeTruthy();
	});

	it("preserva a vez e a ordem recebidas enquanto a leitura da reconexão está em andamento", async () => {
		const lia = row("c-lia", "tok-lia", 18, 10, 0);
		const nix = row("c-nix", "tok-nix", 4, 10, 1);
		db.combatants = [lia, nix];
		db.round = 1;
		db.turnId = lia.id;
		useVTTStore.setState({
			isGM: false,
			tokens: [
				token({ id: lia.token_id, name: "Lia" }),
				token({ id: nix.token_id, name: "Nix" }),
			],
		});
		render(<VTTCombatPanel />);
		await waitFor(() => expect(db.selects).toBe(4));
		await waitFor(() => expect(useCombatStore.getState().turnId).toBe(lia.id));

		let release = () => {};
		db.gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		act(() => {
			db.onStatus?.("CHANNEL_ERROR");
			db.onStatus?.("SUBSCRIBED");
		});
		await waitFor(() => expect(db.selects).toBe(6));
		const fasterNix = { ...nix, initiative: 20 };
		db.combatants = [lia, fasterNix];
		db.round = 2;
		db.turnId = nix.id;
		act(() => {
			db.onCombatant?.({ eventType: "UPDATE", new: fasterNix });
			db.onTurn?.({ new: { combat_round: 2, combat_turn_id: nix.id } });
		});
		expect(useCombatStore.getState()).toMatchObject({
			turnId: nix.id,
			round: 2,
		});
		expect(
			useCombatStore.getState().combatants.find(({ id }) => id === nix.id)
				?.initiative,
		).toBe(20);

		const snapshots: [string | null, number | null | undefined][] = [];
		const stop = useCombatStore.subscribe((state) => {
			snapshots.push([
				state.turnId,
				state.combatants.find(({ id }) => id === nix.id)?.initiative,
			]);
		});
		try {
			db.gate = null;
			await act(async () => release());
			expect(db.selects).toBe(8);
			expect(snapshots).toEqual([[nix.id, 20]]);
		} finally {
			stop();
		}
	});

	it("no celular o combate abre na folha de baixo", async () => {
		window.matchMedia = ((query: string) => ({
			matches: query.includes("max-width"),
			media: query,
			addEventListener: () => {},
			removeEventListener: () => {},
			addListener: () => {},
			removeListener: () => {},
			dispatchEvent: () => false,
			onchange: null,
		})) as unknown as typeof window.matchMedia;
		render(<VTTCombatPanel />);
		expect(await screen.findByTestId("bottom-sheet-handle")).toBeTruthy();
		expect(screen.getByRole("dialog", { name: "Combate" })).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Fechar" })).toBeNull();
		expect(
			screen.getByRole("button", { name: "Adicionar selecionados" }),
		).toBeTruthy();
	});

	it("no celular o sheet de combate não cobre o mapa com overlay", async () => {
		window.matchMedia = ((query: string) => ({
			matches: query.includes("max-width"),
			media: query,
			addEventListener: () => {},
			removeEventListener: () => {},
			addListener: () => {},
			removeListener: () => {},
			dispatchEvent: () => false,
			onchange: null,
		})) as unknown as typeof window.matchMedia;
		const onMap = vi.fn();
		render(
			<>
				<div
					aria-label="mapa"
					role="application"
					onPointerDown={onMap}
					onWheel={onMap}
				/>
				<VTTCombatPanel />
			</>,
		);
		expect(await screen.findByRole("dialog", { name: "Combate" })).toBeTruthy();
		expect(document.querySelector("[data-slot='dialog-overlay']")).toBeNull();
		expect(document.querySelector(".backdrop-blur-md")).toBeNull();
		const map = screen.getByRole("application", { name: "mapa" });
		expect(map.closest("[aria-hidden='true']")).toBeNull();
		expect(map.hasAttribute("inert")).toBe(false);
		fireEvent.pointerDown(map);
		fireEvent.wheel(map);
		expect(onMap).toHaveBeenCalled();
		expect(screen.getByRole("dialog", { name: "Combate" })).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Fechar" })).toBeNull();
	});

	it("mostra a foto, só o nome sem foto, e esconde foto oculta do jogador", async () => {
		const lia = "https://img.test/lia.png";
		const sombra = "https://img.test/sombra.png";
		const sentinela = "https://img.test/sentinela.png";
		const seen: string[] = [];
		const pending: Array<{ onload: (() => void) | null }> = [];
		class FakeImage {
			onload: (() => void) | null = null;
			onerror: (() => void) | null = null;
			referrerPolicy = "";
			crossOrigin: string | null = null;
			set src(value: string) {
				seen.push(value);
				pending.push(this);
			}
		}
		vi.stubGlobal("Image", FakeImage);
		const portraitOf = (label: string) =>
			screen.getByRole("listitem", { name: label });
		try {
			db.combatants = [
				row("c-lia", "tok-lia", 18, 14, 0),
				row("c-goblin", "tok-goblin", 12, 10, 1),
				row("c-sombra", "tok-sombra", 20, 12, 2),
				row("c-sentinela", "tok-sentinela", 9, 10, 3),
			];
			db.round = 1;
			db.turnId = "c-lia";
			useVTTStore.setState({
				isGM: true,
				tokens: [
					token({ id: "tok-lia", name: "Lia", avatarUrl: lia }),
					token({ id: "tok-goblin", name: "Goblin" }),
					token({
						id: "tok-sombra",
						name: "Sombra",
						isHidden: true,
						avatarUrl: sombra,
					}),
					token({
						id: "tok-sentinela",
						name: "Sentinela",
						layer: "gm",
						avatarUrl: sentinela,
					}),
				],
			});
			render(<VTTCombatPanel />);
			expect(
				await screen.findByRole("listitem", { name: "Goblin" }),
			).toBeTruthy();
			expect(
				portraitOf("Goblin").querySelector("[data-slot='avatar']"),
			).toBeNull();
			expect(
				[...document.querySelectorAll("[data-slot='avatar-fallback']")].map(
					(node) => node.textContent,
				),
			).toEqual(["Sombra", "Lia", "Sentinela"]);
			expect(new Set(seen)).toEqual(new Set([lia, sombra, sentinela]));
			await act(async () => {
				for (const image of pending) image.onload?.();
			});
			expect(portraitOf("Lia").querySelector("img")?.getAttribute("src")).toBe(
				lia,
			);
			expect(
				portraitOf("Sombra").querySelector("img")?.getAttribute("src"),
			).toBe(sombra);
			expect(
				portraitOf("Sentinela").querySelector("img")?.getAttribute("src"),
			).toBe(sentinela);

			cleanup();
			seen.length = 0;
			pending.length = 0;
			window.matchMedia = ((query: string) => ({
				matches: query.includes("max-width"),
				media: query,
				addEventListener: () => {},
				removeEventListener: () => {},
				addListener: () => {},
				removeListener: () => {},
				dispatchEvent: () => false,
				onchange: null,
			})) as unknown as typeof window.matchMedia;
			useVTTStore.setState({ isGM: false });
			render(<VTTCombatPanel />);
			expect(
				await screen.findByRole("dialog", { name: "Combate" }),
			).toBeTruthy();
			expect(screen.queryByText("Sombra")).toBeNull();
			expect(screen.queryByText("Sentinela")).toBeNull();
			expect(
				portraitOf("Goblin").querySelector("[data-slot='avatar']"),
			).toBeNull();
			expect(new Set(seen)).toEqual(new Set([lia]));
			expect(document.body.innerHTML).not.toContain(sombra);
			expect(document.body.innerHTML).not.toContain(sentinela);
			await act(async () => {
				for (const image of pending) image.onload?.();
			});
			expect(portraitOf("Lia").querySelector("img")?.getAttribute("src")).toBe(
				lia,
			);
			expect(
				portraitOf("Lia").querySelector("[data-slot='avatar-fallback']"),
			).toBeNull();
			expect(screen.getByText("18")).toBeTruthy();
			expect(screen.queryByRole("spinbutton")).toBeNull();
		} finally {
			vi.unstubAllGlobals();
		}
	});
});
