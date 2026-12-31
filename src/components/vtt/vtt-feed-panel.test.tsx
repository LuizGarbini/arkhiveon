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
import { useRPGStore } from "@/lib/store";
import type { Character } from "@/lib/store/types";
import { FEED_EMPTY_TEXT, SECRET_ROLL_TEXT } from "@/lib/vtt/feed-line";
import { useRollStore } from "@/lib/vtt/roll-store";
import { useVTTStore } from "@/lib/vtt/vtt-store";

const db = vi.hoisted(() => ({
	sessionId: null as string | null,
	sessions: [] as { id: string; started_at: string }[],
	rolls: [] as Record<string, unknown>[],
	results: [] as Record<string, unknown>[],
	gate: null as Promise<void> | null,
	rollError: null as { message: string; code: string } | null,
	rollsCalls: 0,
	damageCalls: [] as string[],
	lastFormula: null as string | null,
	chatCalls: 0,
	sessionCalls: 0,
	onRoll: null as
		| null
		| ((payload: { eventType: string; new: Record<string, unknown> }) => void),
	onStatus: null as null | ((status: string) => void),
}));

vi.mock("@/lib/auth", () => ({
	useAuth: () => ({ user: { id: "user-m" }, loading: false }),
}));

vi.mock("@/lib/supabase", () => ({
	getSupabase: () => ({
		from: (table: string) => {
			let rollId: string | undefined;
			const payload = async () => {
				if (db.gate) await db.gate;
				if (table === "campaigns") {
					return {
						data: { current_feed_session_id: db.sessionId },
						error: null,
					};
				}
				if (table === "vtt_feed_sessions") {
					return { data: db.sessions, error: null };
				}
				if (table === "vtt_rolls") {
					return { data: db.rolls, error: null };
				}
				return { data: db.results, error: null };
			};
			const builder = {
				select: () => builder,
				eq: (column: string, value: string) => {
					if (column === "roll_id") rollId = value;
					return builder;
				},
				in: () => payload(),
				order: () => (table === "vtt_rolls" ? builder : payload()),
				range: () => payload(),
				maybeSingle: async () => {
					const response = await payload();
					if (table === "vtt_roll_results" && Array.isArray(response.data)) {
						return {
							...response,
							data: db.results.find((row) => row.roll_id === rollId) ?? null,
						};
					}
					return response;
				},
			};
			return builder;
		},
		rpc: async (
			name: string,
			args?: { p_formula?: string; p_roll_id?: string },
		) => {
			if (db.gate) await db.gate;
			if (name === "get_campaign_members") return { data: [], error: null };
			if (name === "roll_dice_once" || name === "roll_dice") {
				db.rollsCalls += 1;
				db.lastFormula = args?.p_formula ?? null;
				if (db.rollError) return { data: null, error: db.rollError };
				return {
					data: {
						id: "roll-new",
						total: 14,
						is_secret: false,
						formula: "1d20",
					},
					error: null,
				};
			}
			if (name === "apply_vtt_targeted_damage") {
				db.damageCalls.push(args?.p_roll_id ?? "");
				return { data: { applied: true }, error: null };
			}
			if (name === "post_table_message_once") {
				db.chatCalls += 1;
				return { data: "chat-1", error: null };
			}
			db.sessionCalls += 1;
			db.sessionId = "s2";
			db.sessions = [
				...db.sessions,
				{ id: "s2", started_at: "2026-10-29T19:00:00.000Z" },
			];
			db.rolls = [];
			return { data: "s2", error: null };
		},
		channel: () => {
			const channel = {
				on: (...args: unknown[]) => {
					const callback = args.at(-1);
					if (typeof callback === "function") {
						db.onRoll = callback as (payload: {
							eventType: string;
							new: Record<string, unknown>;
						}) => void;
					}
					return channel;
				},
				subscribe: (cb?: (status: string) => void) => {
					db.onStatus = cb ?? null;
					cb?.("SUBSCRIBED");
					return channel;
				},
			};
			return channel;
		},
		removeChannel: () => Promise.resolve("ok"),
	}),
}));

import { VTTFeedPanel } from "./vtt-feed-panel";
import { VTTLiveDice } from "./vtt-live-dice";

const publicRoll = {
	id: "roll-lia",
	campaign_id: "camp-1",
	scene_id: "scene-1",
	session_id: "s1",
	author_id: "user-j",
	character_id: null,
	kind: "roll",
	formula: "1d20+2",
	label: null,
	message: null,
	is_secret: false,
	created_at: "2026-10-29T18:05:00.000Z",
};

const secretRoll = {
	id: "roll-secret",
	campaign_id: "camp-1",
	scene_id: "scene-1",
	session_id: "s1",
	author_id: "user-m",
	character_id: null,
	kind: "roll",
	formula: null,
	label: null,
	message: null,
	is_secret: true,
	created_at: "2026-10-29T18:06:00.000Z",
};

beforeEach(() => {
	db.sessionId = null;
	db.sessions = [];
	db.rolls = [];
	db.results = [];
	db.gate = null;
	db.rollError = null;
	db.rollsCalls = 0;
	db.damageCalls = [];
	db.lastFormula = null;
	db.chatCalls = 0;
	db.sessionCalls = 0;
	db.onRoll = null;
	db.onStatus = null;
	localStorage.clear();
	useRollStore.getState().reset();
	useRollStore.setState({ panelOpen: true });
	useVTTStore.setState({
		isGM: true,
		isCoGM: false,
		activeSceneId: "scene-1",
		tokens: [],
		selectedTokenIds: [],
	});
	useRPGStore.setState({ activeCampaignId: "camp-1", characters: [] });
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

describe("feed da mesa", () => {
	it("envia a seleção de dados mistos como uma única jogada e mantém a fórmula", async () => {
		render(<VTTFeedPanel />);
		fireEvent.click(
			await screen.findByRole("button", { name: "Combinar dados" }),
		);
		fireEvent.click(screen.getByRole("button", { name: "Adicionar d6" }));
		fireEvent.click(screen.getByRole("button", { name: "Adicionar d6" }));
		fireEvent.click(screen.getByRole("button", { name: "Adicionar d20" }));
		fireEvent.click(screen.getByRole("button", { name: "Remover um d6" }));
		expect(db.rollsCalls).toBe(0);
		fireEvent.click(screen.getByRole("button", { name: "Rolar 2 dados" }));
		await waitFor(() => expect(db.lastFormula).toBe("1d6+1d20"));
		expect(db.rollsCalls).toBe(1);
		const field = screen.getByRole<HTMLInputElement>("textbox", {
			name: "Fórmula",
		});
		expect(field.value).toBe("1d6+1d20");
	});

	it.each([
		{ face: 20, outcome: "critical", projectile: false, author: false },
		{ face: 12, outcome: "targeted", projectile: false, author: false },
		{ face: 12, outcome: "targeted", projectile: true, author: false },
		{ face: 12, outcome: "miss", projectile: true, author: true },
	])(
		"mostra o resultado conhecido quando o dado assenta ($outcome, projétil $projectile)",
		async ({ face, outcome, projectile, author }) => {
			const visible = vi
				.spyOn(document, "hidden", "get")
				.mockReturnValue(false);
			const originalMatchMedia = window.matchMedia;
			window.matchMedia = (query) => ({
				...originalMatchMedia(query),
				matches: query === "(prefers-reduced-motion: reduce)",
			});
			try {
				db.sessionId = "s1";
				useVTTStore.setState({
					isGM: false,
					activeSceneId: "scene-1",
					attackFeedback: null,
				});
				render(
					<>
						<VTTFeedPanel />
						<VTTLiveDice
							campaignId="camp-1"
							sceneId="scene-1"
							isGM={author}
							viewerId={author ? publicRoll.author_id : "spectator"}
						/>
					</>,
				);
				await screen.findByRole("button", { name: /^Rolar$/ });
				if (author)
					useRollStore.getState().setResult({
						rollId: publicRoll.id,
						total: face + 2,
						details: {
							formula: "1d20+2",
							count: 1,
							faces: 20,
							modifier: 2,
							rolls: [],
						},
						localAttackOutcome: "miss",
					});
				expect(useVTTStore.getState().attackFeedback).toBeNull();
				db.results = [
					{
						roll_id: publicRoll.id,
						total: face + 2,
						details: {
							formula: "1d20+2",
							count: 1,
							faces: 20,
							modifier: 2,
							rolls: [face],
							attack_check: {
								attacker_id: "scout",
								target_id: "guardian",
								...(projectile && { projectile }),
							},
						},
					},
				];
				await act(async () => {
					db.onRoll?.({
						eventType: "INSERT",
						new: { ...publicRoll, created_at: new Date().toISOString() },
					});
				});
				expect(await screen.findByText(`Resultado: ${face + 2}`)).toBeTruthy();
				expect(useVTTStore.getState().attackFeedback).toMatchObject({
					attackerId: "scout",
					targetId: "guardian",
					outcome,
					...(projectile && { projectile }),
				});
				fireEvent.click(screen.getByRole("button", { name: "Fechar rolagem" }));
				expect(screen.queryByText(`Resultado: ${face + 2}`)).toBeNull();
				expect(screen.getByText(String(face + 2))).toBeTruthy();
			} finally {
				visible.mockRestore();
				window.matchMedia = originalMatchMedia;
			}
		},
	);

	it("mantém a ordem e mostra resultados pendentes ao voltar sem disparar os golpes", async () => {
		const visibility = vi
			.spyOn(document, "hidden", "get")
			.mockReturnValue(false);
		try {
			useRollStore.getState().setStatus("ready");
			useVTTStore.setState({ activeSceneId: "scene-1", attackFeedback: null });
			render(
				<VTTLiveDice
					campaignId="camp-1"
					sceneId="scene-1"
					isGM={false}
					viewerId="spectator"
				/>,
			);
			const record = (id: string, value: number, attack = false) => {
				const formula = attack ? "1d20" : "1d6";
				const store = useRollStore.getState();
				store.upsertEntry({
					id,
					campaignId: "camp-1",
					sceneId: "scene-1",
					sessionId: "s1",
					authorId: "scout",
					kind: "roll",
					formula,
					characterId: null,
					message: null,
					label: null,
					isSecret: false,
					createdAt: new Date().toISOString(),
				});
				store.setResult({
					rollId: id,
					total: value,
					details: {
						formula,
						count: 1,
						faces: attack ? 20 : 6,
						modifier: 0,
						rolls: [value],
					},
					...(attack && {
						attackCheck: {
							attackerId: "scout",
							targetId: "guardian",
							projectile: "spell" as const,
						},
					}),
				});
			};
			act(() => {
				record("first", 4);
				record("second", 6);
			});
			expect(await screen.findByText("Resultado: 4")).toBeTruthy();
			expect(screen.getByText("1 rolagem na fila")).toBeTruthy();
			fireEvent.click(screen.getByRole("button", { name: "Próxima rolagem" }));
			expect(await screen.findByText("Resultado: 6")).toBeTruthy();
			visibility.mockReturnValue(true);
			fireEvent(document, new Event("visibilitychange"));
			act(() => record("background", 3, true));
			expect(screen.queryByText("Resultado: 3")).toBeNull();
			visibility.mockReturnValue(false);
			fireEvent(document, new Event("visibilitychange"));
			expect(await screen.findByText("Resultado: 6")).toBeTruthy();
			fireEvent.click(screen.getByRole("button", { name: "Próxima rolagem" }));
			expect(await screen.findByText("Resultado: 3")).toBeTruthy();
			expect(useVTTStore.getState().attackFeedback).toBeNull();
			fireEvent.click(screen.getByRole("button", { name: "Fechar rolagem" }));
			expect(screen.queryByText("Resultado: 3")).toBeNull();
			expect(useRollStore.getState().entries.map(({ id }) => id)).toEqual([
				"first",
				"second",
				"background",
			]);
			act(() => record("live-again", 2));
			expect(await screen.findByText("Resultado: 2")).toBeTruthy();
		} finally {
			visibility.mockRestore();
		}
	});

	it("o chat rola o histórico e o botão Rolar continua visível", async () => {
		render(<VTTFeedPanel />);
		const roll = await screen.findByRole("button", {
			name: /^Rolar$/,
		});
		const panel = screen.getByTestId("feed-panel");
		const history = screen.getByRole("log", { name: "Rolagens e mensagens" });
		expect(panel.classList.contains("overflow-hidden")).toBe(true);
		expect(panel.classList.contains("bottom-4")).toBe(true);
		expect(panel.classList.contains("right-3")).toBe(true);
		expect(panel.classList.contains("w-[min(28rem,calc(100vw-6.5rem))]")).toBe(
			true,
		);
		expect(history.classList.contains("overflow-y-auto")).toBe(true);
		expect(roll.classList.contains("min-h-[44px]")).toBe(true);
	});

	it("carrega com esqueleto e não mostra o vazio nem o botão de rolar", async () => {
		let release: (() => void) | undefined;
		db.gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		render(<VTTFeedPanel />);
		expect(screen.getByLabelText("Carregando feed")).toBeTruthy();
		expect(screen.queryByText(FEED_EMPTY_TEXT)).toBeNull();
		expect(screen.queryByRole("button", { name: "Rolar" })).toBeNull();
		expect(
			screen.queryByRole("button", { name: "Limpar o chat da mesa" }),
		).toBeNull();
		await act(async () => {
			release?.();
		});
		expect(await screen.findByText(FEED_EMPTY_TEXT)).toBeTruthy();
	});

	it("jogador vê a linha secreta sem fórmula nem total", async () => {
		db.sessionId = "s1";
		db.sessions = [{ id: "s1", started_at: "2026-10-29T18:00:00.000Z" }];
		db.rolls = [publicRoll, secretRoll];
		db.results = [
			{
				roll_id: "roll-secret",
				total: 18,
				details: {
					formula: "1d20+3",
					count: 1,
					faces: 20,
					modifier: 3,
					rolls: [15],
				},
			},
			{
				roll_id: "roll-lia",
				total: 11,
				details: {
					formula: "1d20+2",
					count: 1,
					faces: 20,
					modifier: 2,
					rolls: [9],
				},
			},
		];
		useVTTStore.setState({ isGM: false });
		render(<VTTFeedPanel />);
		expect(await screen.findByText(SECRET_ROLL_TEXT)).toBeTruthy();
		expect(screen.getByText("1d20+2")).toBeTruthy();
		expect(screen.getByText("11")).toBeTruthy();
		expect(screen.queryByText("18")).toBeNull();
		expect(screen.queryByText("1d20+3")).toBeNull();
		expect(screen.queryByText("Secreta")).toBeNull();
		expect(
			screen.queryByRole("button", { name: "Limpar o chat da mesa" }),
		).toBeNull();
		expect(document.querySelector("select")).toBeNull();
	});

	it("mestre vê o valor da rolagem secreta e o modo no Select do DS", async () => {
		db.sessionId = "s1";
		db.sessions = [{ id: "s1", started_at: "2026-10-29T18:00:00.000Z" }];
		db.rolls = [secretRoll];
		db.results = [
			{
				roll_id: "roll-secret",
				total: 18,
				details: {
					formula: "1d20+3",
					count: 1,
					faces: 20,
					modifier: 3,
					rolls: [15],
				},
			},
		];
		render(<VTTFeedPanel />);
		expect(await screen.findByText("Secreta")).toBeTruthy();
		expect(screen.getByText("18")).toBeTruthy();
		expect(screen.getByText("1d20+3")).toBeTruthy();
		expect(screen.queryByText(SECRET_ROLL_TEXT)).toBeNull();
		expect(
			screen.getByRole("combobox", { name: "Modo da rolagem" }),
		).toBeTruthy();
		expect(screen.getByText("Pública")).toBeTruthy();
		expect(document.querySelector("select")).toBeNull();
		expect(document.querySelector("option")).toBeNull();
	});

	it("mensagem vazia não envia, e a sessão nova pede confirmação", async () => {
		db.sessionId = "s1";
		db.sessions = [{ id: "s1", started_at: "2026-10-29T18:00:00.000Z" }];
		db.rolls = [publicRoll];
		db.results = [
			{
				roll_id: "roll-lia",
				total: 11,
				details: {
					formula: "1d20+2",
					count: 1,
					faces: 20,
					modifier: 2,
					rolls: [9],
				},
			},
		];
		render(<VTTFeedPanel />);
		expect(await screen.findByText("1d20+2")).toBeTruthy();
		expect(
			(screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement)
				.disabled,
		).toBe(true);
		fireEvent.click(
			screen.getByRole("button", { name: "Limpar o chat da mesa" }),
		);
		expect(
			await screen.findByRole("heading", { name: "Limpar o chat da mesa?" }),
		).toBeTruthy();
		expect(
			screen.getByText(
				"As rolagens e mensagens somem da mesa para todos. Essa ação não pode ser desfeita.",
			),
		).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
		await waitFor(() =>
			expect(
				screen.queryByRole("heading", { name: "Limpar o chat da mesa?" }),
			).toBeNull(),
		);
		expect(db.sessionCalls).toBe(0);
		expect(screen.getByText("1d20+2")).toBeTruthy();
		fireEvent.click(
			screen.getByRole("button", { name: "Limpar o chat da mesa" }),
		);
		fireEvent.click(
			await screen.findByRole("button", { name: "Limpar o chat" }),
		);
		await waitFor(() => expect(db.sessionCalls).toBe(1));
		expect(await screen.findByText("Chat novo: começa em branco")).toBeTruthy();
		expect(screen.queryByText("1d20+2")).toBeNull();
	});

	it("no celular o feed abre sem escurecer o mapa", async () => {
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
				<div role="application" aria-label="mapa" onPointerDown={onMap} />
				<VTTFeedPanel />
			</>,
		);
		expect(
			await screen.findByRole("dialog", { name: "Rolagens e chat" }),
		).toBeTruthy();
		expect(document.querySelector("[data-slot='dialog-overlay']")).toBeNull();
		const toggle = await screen.findByRole("button", { name: "Dados" });
		expect(toggle.getAttribute("aria-expanded")).toBe("false");
		const input = screen.getByLabelText("Mensagem");
		fireEvent.change(input, { target: { value: "Minha ação" } });
		fireEvent.click(toggle);
		expect(toggle.getAttribute("aria-expanded")).toBe("true");
		fireEvent.click(screen.getByRole("button", { name: "Combinar dados" }));
		fireEvent.click(screen.getByRole("button", { name: "Adicionar d8" }));
		fireEvent.click(toggle);
		expect((input as HTMLInputElement).value).toBe("Minha ação");
		fireEvent.click(toggle);
		expect((screen.getByLabelText("Fórmula") as HTMLInputElement).value).toBe(
			"1d8",
		);
		expect(db.rollsCalls).toBe(0);
		const map = screen.getByRole("application", { name: "mapa" });
		fireEvent.pointerDown(map);
		expect(onMap).toHaveBeenCalled();
		expect(
			screen.getByRole("dialog", { name: "Rolagens e chat" }),
		).toBeTruthy();
		fireEvent.click(
			screen.getByRole("button", { name: "Fechar rolagens e chat" }),
		);
		expect(
			screen.queryByRole("dialog", { name: "Rolagens e chat" }),
		).toBeNull();
		expect(db.rollsCalls).toBe(0);
	});

	it("a linha secreta chega 5 vezes e continua sem valor depois de reconectar", async () => {
		db.sessionId = "s1";
		db.sessions = [{ id: "s1", started_at: "2026-10-29T18:00:00.000Z" }];
		useVTTStore.setState({ isGM: false });
		render(<VTTFeedPanel />);
		expect(await screen.findByText(/Chat novo/)).toBeTruthy();
		for (let index = 0; index < 5; index++) {
			const row = {
				id: `secret-${index}`,
				campaign_id: "camp-1",
				scene_id: "scene-1",
				session_id: "s1",
				author_id: "user-m",
				character_id: null,
				kind: "roll",
				formula: null,
				label: null,
				message: null,
				is_secret: true,
				created_at: `2026-10-29T18:10:0${index}.000Z`,
			};
			db.rolls.push(row);
			db.results.push({
				roll_id: row.id,
				total: 21 + index,
				details: {
					formula: `9d9+${index}`,
					count: 9,
					faces: 9,
					modifier: index,
					rolls: [index + 1],
				},
			});
			act(() => {
				db.onRoll?.({ eventType: "INSERT", new: row });
			});
		}
		expect(screen.getAllByText(SECRET_ROLL_TEXT)).toHaveLength(5);
		for (let index = 0; index < 5; index++) {
			expect(screen.queryByText(String(21 + index))).toBeNull();
			expect(screen.queryByText(`9d9+${index}`)).toBeNull();
		}
		act(() => {
			db.onStatus?.("CHANNEL_ERROR");
			db.onStatus?.("SUBSCRIBED");
		});
		await waitFor(() =>
			expect(screen.getAllByText(SECRET_ROLL_TEXT)).toHaveLength(5),
		);
		for (let index = 0; index < 5; index++) {
			expect(screen.queryByText(String(21 + index))).toBeNull();
			expect(screen.queryByText(`9d9+${index}`)).toBeNull();
		}
	});
});

describe("chat refinado", () => {
	it("/r 2d6+3 na caixa de mensagem rola em vez de enviar texto", async () => {
		render(<VTTFeedPanel />);
		const input = await screen.findByLabelText("Mensagem");
		fireEvent.change(input, { target: { value: "/r 2d6+3" } });
		fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
		await waitFor(() => expect(db.rollsCalls).toBe(1));
		expect(db.chatCalls).toBe(0);
		await waitFor(() => expect((input as HTMLInputElement).value).toBe(""));
	});

	it("/r com fórmula errada avisa e não envia nada", async () => {
		render(<VTTFeedPanel />);
		const input = await screen.findByLabelText("Mensagem");
		fireEvent.change(input, { target: { value: "/r banana" } });
		expect(
			(screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement)
				.disabled,
		).toBe(true);
		expect(screen.getByRole("alert").textContent).toMatch(/Fórmula inválida/);
	});

	it("o cartão mostra o rótulo da ficha, os dados e o crítico", async () => {
		db.sessionId = "s1";
		db.sessions = [{ id: "s1", started_at: "2026-10-29T18:00:00.000Z" }];
		db.rolls = [{ ...publicRoll, formula: "1d20+5", label: "Ataque" }];
		db.results = [
			{
				roll_id: "roll-lia",
				total: 25,
				details: {
					formula: "1d20+5",
					count: 1,
					faces: 20,
					modifier: 5,
					rolls: [20],
				},
			},
		];
		render(<VTTFeedPanel />);
		expect(await screen.findByText("Ataque")).toBeTruthy();
		expect(screen.getByText("25")).toBeTruthy();
		expect(screen.getByText("Crítico")).toBeTruthy();
		const dice = screen.getByRole("list", { name: "Dados" });
		expect(dice.textContent).toBe("20+5");
	});
});

describe("Dano com alvo no histórico", () => {
	function showTargetedDamage(
		target: { characterId?: string; hasIndependentSheet?: boolean } = {},
	) {
		db.sessionId = "s1";
		db.rolls = [
			{ ...publicRoll, label: "Espada → Guardião · Dano", formula: "1d6+2" },
		];
		db.results = [
			{
				roll_id: publicRoll.id,
				total: 7,
				details: {
					formula: "1d6+2",
					count: 1,
					faces: 6,
					modifier: 2,
					rolls: [5],
					attack_damage: { target_id: "guard" },
				},
			},
		];
		useVTTStore.setState({
			tokens: [
				{
					id: "guard",
					name: "Guardião",
					sceneId: "scene-1",
					layer: "token",
					isHidden: false,
					hpCurrent: 5,
					hpMax: 10,
					tempHp: 3,
					...target,
				},
			] as never,
		});
		render(<VTTFeedPanel />);
	}

	it("permite ao co-mestre confirmar o dano rolado por um jogador", async () => {
		useVTTStore.setState({ isGM: false, isCoGM: true });
		showTargetedDamage();
		fireEvent.click(
			await screen.findByRole("button", { name: "Revisar dano" }),
		);
		expect(screen.getByText("Aplicar", { exact: false }).textContent).toContain(
			"7 de dano a Guardião",
		);
		expect(screen.getByText("5 → 1")).toBeTruthy();
		expect(screen.getByText("3 → 0")).toBeTruthy();
		expect(db.damageCalls).toEqual([]);
		fireEvent.click(screen.getByRole("button", { name: "Confirmar dano" }));
		expect(await screen.findByText("Dano aplicado")).toBeTruthy();
		expect(db.damageCalls).toEqual([publicRoll.id]);
		expect(screen.queryByRole("button", { name: "Confirmar dano" })).toBeNull();
	});

	it.each([
		{ independent: false, current: "18 → 15", temporary: "4 → 0" },
		{ independent: true, current: "5 → 1", temporary: "3 → 0" },
	])(
		"usa a fonte de PV que receberá o dano (cópia independente: $independent)",
		async ({ independent, current, temporary }) => {
			const characters = useRPGStore.getState().characters;
			useRPGStore.setState({
				characters: [
					{
						id: "official",
						system: "dnd2024",
						health: 18,
						healthMax: 20,
						tempHealth: 4,
					} as Character,
				],
			});
			try {
				showTargetedDamage({
					characterId: "official",
					hasIndependentSheet: independent,
				});
				fireEvent.click(
					await screen.findByRole("button", { name: "Revisar dano" }),
				);
				expect(screen.getByText(current)).toBeTruthy();
				expect(screen.getByText(temporary)).toBeTruthy();
				expect(db.damageCalls).toEqual([]);

				if (independent) {
					act(() => useVTTStore.getState().updateToken("guard", { tempHp: 8 }));
					expect(screen.getByText("5 → 5")).toBeTruthy();
					expect(screen.getByText("8 → 1")).toBeTruthy();
				}
			} finally {
				cleanup();
				useRPGStore.setState({ characters });
			}
		},
	);

	it("não oferece a confirmação ao jogador", async () => {
		useVTTStore.setState({ isGM: false, isCoGM: false });
		showTargetedDamage();
		expect(await screen.findByText("Espada → Guardião · Dano")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Revisar dano" })).toBeNull();
		expect(db.damageCalls).toEqual([]);
	});
});

describe("Revisão de dano durante a partida", () => {
	function start(isGM = true, isCoGM = false) {
		vi.spyOn(document, "hidden", "get").mockReturnValue(false);
		useRollStore.setState({
			panelOpen: false,
			sessionId: "s1",
			status: "ready",
		});
		useVTTStore.setState({
			isGM,
			isCoGM,
			tokens: [
				{
					id: "guard",
					name: "Guardião",
					sceneId: "scene-1",
					layer: "token",
					isHidden: false,
					hpCurrent: 20,
					hpMax: 20,
				},
				{
					id: "hidden",
					name: "Segredo da cripta",
					sceneId: "scene-1",
					layer: "gm",
					isHidden: true,
					hpCurrent: 30,
					hpMax: 30,
				},
			] as never,
		});
		render(
			<VTTLiveDice
				campaignId="camp-1"
				sceneId="scene-1"
				isGM={isGM}
				viewerId="user-m"
			/>,
		);
	}

	function damage(id: string, amount: number, secret = false) {
		const store = useRollStore.getState();
		store.upsertEntry({
			id,
			campaignId: "camp-1",
			sceneId: "scene-1",
			sessionId: "s1",
			authorId: "user-j",
			kind: "roll",
			formula: secret ? null : "1d8",
			characterId: null,
			message: null,
			label: secret ? null : "Magia → Guardião · Dano",
			isSecret: secret,
			createdAt: new Date().toISOString(),
		});
		store.setResult({
			rollId: id,
			total: amount,
			details: {
				formula: "1d8",
				count: 1,
				faces: 8,
				modifier: 0,
				rolls: [amount],
			},
			attackDamage: { targetId: secret ? "hidden" : "guard", applied: false },
		});
	}

	afterEach(() => vi.restoreAllMocks());

	it("mantém a prévia da jogada escolhida quando outros danos chegam e confirma só a primeira", async () => {
		start();
		act(() => damage("primeira", 5));
		fireEvent.click(
			await screen.findByRole("button", { name: "Revisar dano da rolagem" }),
		);
		expect(await screen.findByText("20 → 15")).toBeTruthy();
		act(() => {
			damage("segunda", 7);
			damage("secreta", 4, true);
		});
		expect(screen.getByText("20 → 15")).toBeTruthy();
		expect(screen.queryByText(/Segredo da cripta/)).toBeNull();
		expect(db.damageCalls).toEqual([]);
		fireEvent.click(screen.getByRole("button", { name: "Confirmar dano" }));
		// Aplicado, a revisão se fecha sozinha e a próxima rolagem aparece.
		await waitFor(() => expect(db.damageCalls).toEqual(["primeira"]));
		expect(await screen.findByText("Resultado: 7")).toBeTruthy();
	});

	it("mostra o contexto público ao jogador sem revisão, dados secretos ou PV", async () => {
		start(false);
		act(() => {
			damage("secreta", 4, true);
			damage("aberta", 3);
		});
		expect(await screen.findByText("Resultado: 3")).toBeTruthy();
		expect(screen.getByText(/Magia → Guardião/)).toBeTruthy();
		expect(
			screen.queryByRole("button", { name: "Revisar dano da rolagem" }),
		).toBeNull();
		expect(screen.queryByLabelText("Prévia de PV")).toBeNull();
		expect(screen.queryByText(/Segredo da cripta/)).toBeNull();
	});

	it("tira a confirmação do co-mestre se o alvo sair de sua visão", async () => {
		start(false, true);
		act(() => damage("pública", 5));
		fireEvent.click(
			await screen.findByRole("button", { name: "Revisar dano da rolagem" }),
		);
		expect(await screen.findByText("20 → 15")).toBeTruthy();
		act(() =>
			useVTTStore.setState(({ tokens }) => ({
				tokens: tokens.map((t) => ({ ...t, isHidden: true })),
			})),
		);
		expect(screen.queryByRole("button", { name: "Confirmar dano" })).toBeNull();
		expect(screen.queryByText("20 → 15")).toBeNull();
		expect(db.damageCalls).toEqual([]);
	});

	it("retira a prévia quando muda o papel e não envia um segundo pedido depois de outra confirmação", async () => {
		start(false, true);
		act(() => damage("pública", 5));
		fireEvent.click(
			await screen.findByRole("button", { name: "Revisar dano da rolagem" }),
		);
		expect(await screen.findByText("20 → 15")).toBeTruthy();
		act(() => useVTTStore.setState({ isCoGM: false }));
		expect(screen.queryByText("20 → 15")).toBeNull();
		expect(screen.queryByRole("button", { name: "Confirmar dano" })).toBeNull();
		act(() => {
			const store = useRollStore.getState();
			store.setResult({
				...store.results.pública,
				attackDamage: { targetId: "guard", applied: true },
			});
		});
		expect(screen.getByText("Dano aplicado")).toBeTruthy();
		expect(db.damageCalls).toEqual([]);
	});

	it("omite ações do mestre e totais secretos na visão de jogador", async () => {
		start(false);
		act(() => useVTTStore.setState({ isGM: true }));
		act(() => {
			damage("privada", 8, true);
			damage("pública", 2);
		});
		expect(await screen.findByText("Resultado: 2")).toBeTruthy();
		expect(screen.queryByText(/Resultado secreto/)).toBeNull();
		expect(
			screen.queryByRole("button", { name: "Revisar dano da rolagem" }),
		).toBeNull();
	});

	it("recupera só os danos pendentes da cena sem perder a mensagem em edição", async () => {
		db.sessionId = "s1";
		useVTTStore.setState({
			isGM: false,
			isCoGM: true,
			tokens: [
				{
					id: "guard",
					name: "Guardião",
					sceneId: "scene-1",
					layer: "token",
					isHidden: false,
					hpCurrent: 20,
					hpMax: 20,
				},
			] as never,
		});
		render(<VTTFeedPanel />);
		const input = await screen.findByLabelText("Mensagem");
		fireEvent.change(input, { target: { value: "Temos companhia" } });
		act(() => {
			damage("aplicada", 1);
			damage("pendente", 7);
			damage("secreta", 4, true);
			damage("outra-cena", 5);
			damage("outra-sessao", 6);
			const state = useRollStore.getState();
			state.setResult({
				...state.results.aplicada,
				attackDamage: { targetId: "guard", applied: true },
			});
			state.setEntries(
				state.entries.map((entry) =>
					entry.id === "outra-cena"
						? { ...entry, sceneId: "scene-2" }
						: entry.id === "outra-sessao"
							? { ...entry, sessionId: "s2" }
							: entry,
				),
			);
		});
		fireEvent.click(
			await screen.findByRole("button", { name: "1 dano pendente" }),
		);
		expect(screen.queryByText("Dano aplicado")).toBeNull();
		expect(screen.queryByText(SECRET_ROLL_TEXT)).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Revisar dano" }));
		expect(screen.getByText("20 → 13")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Confirmar dano" }));
		await waitFor(() =>
			expect(
				screen.queryByRole("button", { name: "1 dano pendente" }),
			).toBeNull(),
		);
		expect(db.damageCalls).toEqual(["pendente"]);
		fireEvent.click(
			screen.getByRole("button", { name: "Voltar ao histórico" }),
		);
		expect((screen.getByLabelText("Mensagem") as HTMLInputElement).value).toBe(
			"Temos companhia",
		);
	});
});

describe("painel em abas", () => {
	const chatRow = (over: Record<string, unknown>) => ({
		...publicRoll,
		kind: "chat",
		formula: null,
		...over,
	});
	const openSession = () => {
		db.sessionId = "s1";
		db.sessions = [{ id: "s1", started_at: "2026-10-29T18:00:00.000Z" }];
	};
	const tab = (name: RegExp | string) => screen.getByRole("button", { name });

	it("Rolagens e Conversa filtram o mesmo feed, e Tudo traz os dois de volta", async () => {
		openSession();
		useVTTStore.setState({ isGM: false });
		db.rolls = [
			{ ...publicRoll, label: "Ataque" },
			chatRow({
				id: "chat-lia",
				message: "Cubro a escada",
				created_at: "2026-10-29T18:06:00.000Z",
			}),
		];
		render(<VTTFeedPanel />);
		expect(await screen.findByText("Cubro a escada")).toBeTruthy();
		expect(screen.getByText("Ataque")).toBeTruthy();
		expect(tab("Tudo").getAttribute("aria-pressed")).toBe("true");

		fireEvent.click(tab("Rolagens"));
		expect(screen.queryByText("Cubro a escada")).toBeNull();
		expect(screen.getByText("Ataque")).toBeTruthy();

		fireEvent.click(tab("Conversa"));
		expect(screen.getByText("Cubro a escada")).toBeTruthy();
		expect(screen.queryByText("Ataque")).toBeNull();

		fireEvent.click(tab("Tudo"));
		expect(screen.getByText("Cubro a escada")).toBeTruthy();
		expect(screen.getByText("Ataque")).toBeTruthy();
	});

	it("Conversa conta o que chegou com ela fora de vista e zera ao abrir", async () => {
		openSession();
		useVTTStore.setState({ isGM: false });
		db.rolls = [{ ...publicRoll }];
		render(<VTTFeedPanel />);
		await screen.findByText("1d20+2");
		fireEvent.click(tab("Rolagens"));
		expect(document.querySelector("[data-feed-unread]")).toBeNull();

		const incoming = (id: string, author: string) =>
			chatRow({
				id,
				author_id: author,
				message: `fala ${id}`,
				created_at: "2999-01-01T00:00:00.000Z",
			});
		await act(async () => {
			db.onRoll?.({ eventType: "INSERT", new: incoming("c1", "user-j") });
			// A própria fala não conta como nova.
			db.onRoll?.({ eventType: "INSERT", new: incoming("c2", "user-m") });
		});
		await waitFor(() =>
			expect(document.querySelector("[data-feed-unread]")?.textContent).toBe(
				"1",
			),
		);
		expect(tab("Conversa, 1 nova")).toBeTruthy();

		fireEvent.click(tab("Conversa, 1 nova"));
		expect(document.querySelector("[data-feed-unread]")).toBeNull();
		expect(screen.getByText("fala c1")).toBeTruthy();
	});

	it("a fala desta conta vai em balão à direita e a dos outros à esquerda", async () => {
		openSession();
		useVTTStore.setState({ isGM: false });
		db.rolls = [
			chatRow({ id: "c-outro", message: "Vou na frente" }),
			chatRow({
				id: "c-meu",
				author_id: "user-m",
				message: "Fico na porta",
				created_at: "2026-10-29T18:06:00.000Z",
			}),
		];
		render(<VTTFeedPanel />);
		const other = (await screen.findByText("Vou na frente")).closest("li");
		const mine = screen.getByText("Fico na porta").closest("li");
		expect(other?.getAttribute("data-feed-chat")).toBe("other");
		expect(mine?.getAttribute("data-feed-chat")).toBe("mine");
		expect(mine?.classList.contains("flex-row-reverse")).toBe(true);
		expect(other?.classList.contains("flex-row-reverse")).toBe(false);
	});

	it("a fala do mestre sem personagem vira narração, fora dos balões", async () => {
		openSession();
		db.rolls = [
			chatRow({
				id: "c-mestre",
				author_id: "user-m",
				message: "As lentes giram sozinhas.",
			}),
		];
		render(<VTTFeedPanel />);
		const line = (await screen.findByText("As lentes giram sozinhas.")).closest(
			"li",
		);
		expect(line?.hasAttribute("data-feed-narration")).toBe(true);
		expect(line?.textContent).toContain("Narração do mestre");
		expect(document.querySelector("[data-feed-chat]")).toBeNull();
	});

	it("o cartão de rolagem traz dados, total e o selo de falha crítica", async () => {
		openSession();
		db.rolls = [{ ...publicRoll, formula: "1d20+5", label: "Ataque" }];
		db.results = [
			{
				roll_id: "roll-lia",
				total: 6,
				details: {
					formula: "1d20+5",
					count: 1,
					faces: 20,
					modifier: 5,
					rolls: [1],
				},
			},
		];
		render(<VTTFeedPanel />);
		const card = (await screen.findByText("Ataque")).closest(
			"[data-feed-roll]",
		);
		expect(card).toBeTruthy();
		expect(card?.querySelector("[data-feed-total]")?.textContent).toBe("6");
		expect(
			card?.querySelector("[data-feed-highlight='fumble']")?.textContent,
		).toBe("Falha crítica");
		expect(screen.getByRole("list", { name: "Dados" }).textContent).toBe("1+5");
	});

	it("a aba Notas abre as notas sem perder a mensagem em edição", async () => {
		openSession();
		db.rolls = [{ ...publicRoll }];
		render(<VTTFeedPanel />);
		const input = (await screen.findByLabelText(
			"Mensagem",
		)) as HTMLInputElement;
		fireEvent.change(input, { target: { value: "rascunho" } });

		fireEvent.click(tab("Notas do mestre"));
		expect(screen.getByTestId("feed-notes")).toBeTruthy();
		expect(screen.queryByRole("log")).toBeNull();

		fireEvent.click(tab("Tudo"));
		expect(screen.queryByTestId("feed-notes")).toBeNull();
		expect((screen.getByLabelText("Mensagem") as HTMLInputElement).value).toBe(
			"rascunho",
		);
	});
});
