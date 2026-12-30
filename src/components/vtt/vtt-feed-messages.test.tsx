// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useRPGStore } from "@/lib/store";
import type { Character } from "@/lib/store/types";
import { rollOnTable } from "@/lib/vtt/feed-sync";
import { useRollStore } from "@/lib/vtt/roll-store";
import { useVTTStore } from "@/lib/vtt/vtt-store";

type Row = Record<string, unknown>;
type Reply = { data: unknown; error: { code: string; message: string } | null };

/** Banco de mentira com a regra da policy real, provada em supabase/tests. */
const server = vi.hoisted(() => ({
	me: "ana",
	migrated: true,
	/** Próximas respostas que se perdem, depois ou antes de gravar. */
	loseReply: 0,
	offline: false,
	reject: null as { code: string; message: string } | null,
	rolls: [] as Record<string, unknown>[],
	results: [] as Record<string, unknown>[],
	whispers: [] as Record<string, unknown>[],
	calls: [] as { name: string; args: Record<string, unknown> }[],
	channels: new Map<
		string,
		{
			change?: (payload: unknown) => void;
			status?: (status: string) => void;
		}
	>(),
}));

vi.mock("@/lib/auth", () => ({
	useAuth: () => ({ user: { id: server.me }, loading: false }),
}));
vi.mock("@/components/ui/toast", () => ({ showToast: vi.fn() }));
vi.mock("@/lib/vtt/audio", () => ({ playDiceAudio: vi.fn() }));

vi.mock("@/lib/supabase", () => {
	const read = (table: string): Reply => {
		if (table === "campaigns")
			return { data: [{ current_feed_session_id: "s1" }], error: null };
		if (table === "vtt_feed_sessions")
			return {
				data: [{ id: "s1", started_at: "2026-12-15T20:00:00.000Z" }],
				error: null,
			};
		if (table === "vtt_rolls") return { data: server.rolls, error: null };
		if (table === "vtt_roll_results")
			return { data: server.results, error: null };
		if (!server.migrated)
			return { data: null, error: { code: "PGRST205", message: "missing" } };
		return {
			data: server.whispers.filter(
				(row) =>
					row.author_id === server.me ||
					(row.recipient_ids as string[]).includes(server.me),
			),
			error: null,
		};
	};
	const query = (table: string) => {
		const filters: [string, unknown][] = [];
		const rows = (): Reply => {
			const reply = read(table);
			return {
				...reply,
				data:
					(reply.data as Row[] | null)?.filter((row) =>
						filters.every(
							([key, value]) => !(key in row) || row[key] === value,
						),
					) ?? null,
			};
		};
		const builder = {
			select: () => builder,
			eq: (key: string, value: unknown) => {
				filters.push([key, value]);
				return builder;
			},
			order: () => builder,
			in: async () => rows(),
			range: async () => rows(),
			maybeSingle: async () => {
				const reply = rows();
				return { ...reply, data: (reply.data as Row[] | null)?.[0] ?? null };
			},
			// biome-ignore lint/suspicious/noThenProperty: o construtor do supabase-js também é aguardável
			then: (done: (reply: Reply) => unknown) =>
				Promise.resolve(rows()).then(done),
		};
		return builder;
	};
	const rpc = async (name: string, args: Row): Promise<Reply> => {
		if (name === "get_campaign_members")
			return {
				data: [
					["mestre", "owner"],
					["ana", "viewer"],
					["rui", "viewer"],
					["bia", "viewer"],
				].map(([id, role]) => ({
					user_id: id,
					role,
					email: null,
					display_name: id,
				})),
				error: null,
			};
		server.calls.push({ name, args });
		if (server.offline)
			return { data: null, error: { code: "", message: "Failed to fetch" } };
		const once = name.endsWith("_once") || name === "send_table_whisper";
		if (once && !server.migrated)
			return { data: null, error: { code: "PGRST202", message: "missing" } };
		if (server.reject) return { data: null, error: server.reject };
		const whisper = name === "send_table_whisper";
		const list = whisper ? server.whispers : server.rolls;
		let row = once
			? list.find((item) => item.client_key === args.p_client_key)
			: undefined;
		if (!row) {
			row = {
				id: `linha-${server.rolls.length + server.whispers.length + 1}`,
				campaign_id: "mesa",
				scene_id: args.p_scene_id,
				session_id: "s1",
				author_id: server.me,
				character_id: null,
				created_at: new Date().toISOString(),
				message: args.p_message ?? null,
				...(once && { client_key: args.p_client_key }),
				...(whisper
					? { recipient_ids: args.p_recipient_ids }
					: {
							kind: name.startsWith("roll") ? "roll" : "chat",
							formula: args.p_secret ? null : args.p_formula,
							is_secret: args.p_secret === true,
						}),
			};
			list.push(row);
		}
		if (server.loseReply > 0) {
			server.loseReply--;
			return { data: null, error: { code: "", message: "Failed to fetch" } };
		}
		return {
			data: name.startsWith("roll")
				? {
						id: row.id,
						total: 11,
						formula: args.p_formula,
						is_secret: args.p_secret,
					}
				: row.id,
			error: null,
		};
	};
	return {
		getSupabase: () => ({
			from: query,
			rpc,
			channel: (topic: string) => {
				const handlers: {
					change?: (payload: unknown) => void;
					status?: (status: string) => void;
				} = {};
				server.channels.set(topic.split(":")[0], handlers);
				const channel = {
					on: (type: string, _o: unknown, fn: (payload: unknown) => void) => {
						if (type === "postgres_changes") handlers.change = fn;
						return channel;
					},
					subscribe: (fn: (status: string) => void) => {
						handlers.status = fn;
						fn("SUBSCRIBED");
						return channel;
					},
				};
				return channel;
			},
			removeChannel: () => Promise.resolve("ok"),
		}),
	};
});

import { VTTFeedPanel } from "./vtt-feed-panel";

const line = (id: string, author: string, message: string, minute = 1) => ({
	id,
	campaign_id: "mesa",
	scene_id: "cena",
	session_id: "s1",
	author_id: author,
	character_id: null,
	kind: "chat",
	formula: null,
	label: null,
	message,
	is_secret: false,
	created_at: `2026-12-15T20:${String(minute).padStart(2, "0")}:00.000Z`,
});

const player = (userId: string, userName: string, isGM = false) => ({
	userId,
	userName,
	isGM,
	color: "#888888",
	onlineAt: 0,
});

async function openAs(userId: string) {
	cleanup();
	server.me = userId;
	useRollStore.getState().reset();
	useRollStore.setState({ panelOpen: true });
	useVTTStore.setState({ isGM: userId === "mestre" });
	render(<VTTFeedPanel />);
	const input = await screen.findByLabelText<HTMLInputElement>("Mensagem");
	await waitFor(() =>
		expect(useRollStore.getState().whispers).not.toBe("unknown"),
	);
	return input;
}

async function pickRecipient(...names: RegExp[]) {
	fireEvent.click(screen.getByRole("button", { name: "Para toda a mesa" }));
	const list = await screen.findByRole("dialog", { name: "Quem vai ler" });
	for (const name of names)
		fireEvent.click(within(list).getByRole("button", { name }));
}

function write(input: HTMLInputElement, text: string) {
	fireEvent.change(input, { target: { value: text } });
	fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
}

const history = () => screen.getByRole("log", { name: "Rolagens e mensagens" });
const called = (name: string) =>
	server.calls.filter((call) => call.name === name);

beforeEach(() => {
	Object.assign(server, {
		migrated: true,
		loseReply: 0,
		offline: false,
		reject: null,
		rolls: [],
		results: [],
		whispers: [],
		calls: [],
	});
	server.channels.clear();
	localStorage.clear();
	useRPGStore.setState({ activeCampaignId: "mesa", characters: [] });
	useVTTStore.setState({
		isCoGM: false,
		activeSceneId: "cena",
		tokens: [],
		selectedTokenIds: [],
		onlineUsers: [player("mestre", "Caio", true), player("rui", "Rui")],
	});
	window.matchMedia = ((query: string) => ({
		matches: false,
		media: query,
		addEventListener: () => {},
		removeEventListener: () => {},
	})) as unknown as typeof window.matchMedia;
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

it("o sussurro mostra os destinatários antes do envio e só aparece para quem participa", async () => {
	const input = await openAs("ana");
	await pickRecipient(/^Rui/);
	expect(
		screen.getByRole("button", { name: /^Sussurro para Rui/ }),
	).toBeTruthy();
	expect(screen.getByText("Só vocês leem. O mestre não.")).toBeTruthy();
	write(input, "A chave está comigo");
	expect(await screen.findByText(/Você para Rui/)).toBeTruthy();
	expect(called("send_table_whisper")[0].args.p_recipient_ids).toEqual(["rui"]);
	expect(called("post_table_message_once")).toHaveLength(0);
	// Continua em sussurro: a próxima mensagem não volta a ser pública sozinha.
	expect(
		screen.getByRole("button", { name: /^Sussurro para Rui/ }),
	).toBeTruthy();

	await openAs("rui");
	expect(await screen.findByText("A chave está comigo")).toBeTruthy();
	expect(screen.getByText(/Ana para você/)).toBeTruthy();
	// Contorno tracejado e rótulo próprios, fora dos balões da conversa.
	const whisper = screen
		.getByText("A chave está comigo")
		.closest("[data-feed-whisper]");
	expect(whisper?.classList.contains("border-dashed")).toBe(true);
	expect(whisper?.textContent).toContain("Sussurro ·");
	expect(document.querySelector("[data-feed-chat]")).toBeNull();
	// O sussurro é conversa: some em Rolagens e volta em Conversa.
	fireEvent.click(screen.getByRole("button", { name: "Rolagens" }));
	expect(screen.queryByText("A chave está comigo")).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: "Conversa" }));
	expect(screen.getByText("A chave está comigo")).toBeTruthy();

	for (const outsider of ["bia", "mestre"]) {
		await openAs(outsider);
		expect(document.body.textContent).not.toContain("A chave está comigo");
		expect(document.body.textContent).not.toContain("Sussurro ·");
		expect(useRollStore.getState().entries).toEqual([]);
	}
});

it("uma linha de sussurro alheio não é desenhada nem contada, mesmo se chegar ao cliente", async () => {
	await openAs("bia");
	act(() =>
		useRollStore.getState().upsertEntry({
			id: "alheio",
			campaignId: "mesa",
			sceneId: "cena",
			sessionId: "s1",
			authorId: "ana",
			characterId: null,
			kind: "whisper",
			formula: null,
			label: null,
			message: "segredo",
			isSecret: false,
			createdAt: new Date().toISOString(),
			recipientIds: ["rui"],
		}),
	);
	expect(document.body.textContent).not.toContain("segredo");
	expect(screen.queryByText(/nova/)).toBeNull();
});

it("o sussurro chega ao destinatário pelo Realtime", async () => {
	await openAs("rui");
	await waitFor(() =>
		expect(server.channels.get("vtt-whispers")?.change).toBeTruthy(),
	);
	act(() =>
		server.channels.get("vtt-whispers")?.change?.({
			eventType: "INSERT",
			new: {
				...line("w1", "mestre", "Você ouve passos"),
				kind: undefined,
				recipient_ids: ["rui", "ana"],
			},
		}),
	);
	expect(await screen.findByText("Você ouve passos")).toBeTruthy();
	expect(screen.getByText(/Mestre para você e ana/)).toBeTruthy();
});

it("sem a migração, o sussurro fica indisponível com explicação e o texto não vira público", async () => {
	server.migrated = false;
	const input = await openAs("ana");
	fireEvent.click(screen.getByRole("button", { name: "Para toda a mesa" }));
	const list = await screen.findByRole("dialog", { name: "Quem vai ler" });
	expect(
		within(list).getByRole<HTMLButtonElement>("button", { name: /^Rui/ })
			.disabled,
	).toBe(true);
	expect(within(list).getByText(/atualização do banco/)).toBeTruthy();
	// A conversa pública continua, pela RPC antiga.
	write(input, "Olá, mesa");
	expect(await within(history()).findByText("Olá, mesa")).toBeTruthy();
	expect(called("post_table_message")).toHaveLength(1);
	expect(called("send_table_whisper")).toHaveLength(0);
});

it("um banco que recusa o sussurro no envio guarda o texto e não chama o envio público", async () => {
	const input = await openAs("ana");
	await pickRecipient(/^Rui/);
	server.migrated = false;
	write(input, "Só para você");
	expect(await screen.findByText(/Não enviada\./)).toBeTruthy();
	expect(within(history()).getByText("Só para você")).toBeTruthy();
	expect(server.calls.map((call) => call.name)).toEqual(["send_table_whisper"]);
	fireEvent.change(input, { target: { value: "Outra tentativa" } });
	expect(
		screen.getByRole<HTMLButtonElement>("button", { name: "Enviar" }).disabled,
	).toBe(true);
	expect(server.rolls).toEqual([]);
});

it("uma rolagem não sai em público enquanto o sussurro está escolhido", async () => {
	const input = await openAs("ana");
	await pickRecipient(/^Rui/);
	write(input, "/r 1d20");
	expect(screen.getByText(/Rolagens não vão em sussurro/)).toBeTruthy();
	expect(server.calls).toEqual([]);
});

it("tentar de novo repete a chave e os destinatários, sem duplicar", async () => {
	const input = await openAs("ana");
	server.loseReply = 1;
	write(input, "Abro a porta");
	expect(input.value).toBe("");
	expect(await screen.findByText(/Sem conexão com a mesa/)).toBeTruthy();
	expect(within(history()).getByText("Abro a porta")).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
	await waitFor(() => expect(useRollStore.getState().outbox).toEqual([]));
	const keys = called("post_table_message_once").map(
		(call) => call.args.p_client_key,
	);
	expect(keys).toHaveLength(2);
	expect(new Set(keys).size).toBe(1);
	expect(server.rolls).toHaveLength(1);
	expect(within(history()).getAllByText("Abro a porta")).toHaveLength(1);
});

it("a rolagem sem resposta também é repetida com a mesma chave", async () => {
	await openAs("ana");
	server.loseReply = 1;
	fireEvent.click(screen.getByRole("button", { name: "Rolar 1d20" }));
	fireEvent.click(
		await screen.findByRole("button", { name: "Tentar de novo" }),
	);
	await waitFor(() => expect(useRollStore.getState().outbox).toEqual([]));
	expect(
		new Set(called("roll_dice_once").map((call) => call.args.p_client_key))
			.size,
	).toBe(1);
	expect(server.rolls).toHaveLength(1);
});

it("ao reconectar, o pendente que já estava gravado vira mensagem; o outro continua esperando", async () => {
	const input = await openAs("ana");
	server.loseReply = 1;
	write(input, "Chegou ao banco");
	await screen.findByText(/Sem conexão com a mesa/);
	server.offline = true;
	write(input, "Não chegou");
	await waitFor(() =>
		expect(screen.getAllByText(/Sem conexão com a mesa/)).toHaveLength(2),
	);
	server.offline = false;
	act(() => {
		server.channels.get("vtt-rolls")?.status?.("CHANNEL_ERROR");
		server.channels.get("vtt-rolls")?.status?.("SUBSCRIBED");
	});
	await waitFor(() =>
		expect(screen.getAllByText(/Sem conexão com a mesa/)).toHaveLength(1),
	);
	expect(within(history()).getAllByText("Chegou ao banco")).toHaveLength(1);
	expect(useRollStore.getState().outbox[0].content).toMatchObject({
		message: "Não chegou",
	});
	fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
	expect(within(history()).queryByText("Não chegou")).toBeNull();
});

it("quem lê o histórico fica onde está e volta às novas pelo botão", async () => {
	const resized: (() => void)[] = [];
	vi.stubGlobal(
		"ResizeObserver",
		class {
			constructor(fn: () => void) {
				resized.push(fn);
			}
			observe() {}
			unobserve() {}
			disconnect() {}
		},
	);
	server.rolls = [line("a", "rui", "Primeira"), line("b", "rui", "Segunda", 2)];
	await openAs("ana");
	const log = history();
	let height = 1000;
	Object.defineProperties(log, {
		scrollHeight: { get: () => height },
		clientHeight: { get: () => 300 },
	});
	const arrive = (row: Row) =>
		act(() => {
			server.rolls.push(row);
			server.channels.get("vtt-rolls")?.change?.({
				eventType: "INSERT",
				new: row,
			});
			height += 100;
			for (const fn of resized) fn();
		});
	arrive(line("c", "rui", "No fim", 3));
	expect(log.scrollTop).toBe(1100);

	log.scrollTop = 200;
	fireEvent.scroll(log);
	arrive(line("d", "rui", "Nova um", 4));
	expect(log.scrollTop).toBe(200);
	expect(screen.getByRole("button", { name: "1 nova" })).toBeTruthy();
	arrive(line("e", "rui", "Nova dois", 5));
	// Atrasada: entra na ordem do horário e também conta.
	arrive(line("f", "rui", "Do meio", 2));
	expect(log.scrollTop).toBe(200);
	const texts = within(log)
		.getAllByText(/Segunda|Do meio|No fim/)
		.map((node) => node.textContent);
	expect(texts).toEqual(["Segunda", "Do meio", "No fim"]);
	fireEvent.click(screen.getByRole("button", { name: "3 novas" }));
	expect(log.scrollTop).toBe(height);
	expect(screen.queryByRole("button", { name: /novas?$/ })).toBeNull();
});

it("a fala do mestre sem personagem é narração, mesmo com ele ausente", async () => {
	useVTTStore.setState({ onlineUsers: [] });
	server.rolls = [
		line("n", "mestre", "A porta range."),
		line("p", "rui", "Eu entro.", 2),
		line("d", "mestre", "Dado físico · Lobo · Ataque informado 15", 3),
	];
	await openAs("ana");
	expect(await screen.findByText("A porta range.")).toBeTruthy();
	expect(screen.getAllByText("Narração do mestre")).toHaveLength(1);
	expect(screen.getByText("rui")).toBeTruthy();
});

it("o rótulo e a ficha secretos só vão para a função que os protege", async () => {
	useVTTStore.setState({ isGM: true });
	const secret = {
		campaignId: "mesa",
		sceneId: "cena",
		formula: "1d20",
		secret: true,
		characterId: "lich",
		label: "Emboscada",
	};
	await rollOnTable(secret);
	expect(called("roll_dice_once")[0].args).toMatchObject({
		p_label: "Emboscada",
		p_character_id: "lich",
	});
	server.migrated = false;
	await rollOnTable(secret);
	expect(called("roll_dice")).toHaveLength(1);
	expect(called("roll_dice")[0].args).toMatchObject({
		p_label: null,
		p_character_id: null,
	});
	// O banco antigo não guarda, mas quem rolou continua vendo nesta tela.
	expect(Object.values(useRollStore.getState().results).at(-1)).toMatchObject({
		label: "Emboscada",
		characterId: "lich",
	});
});

it("o mestre lê o rótulo e a ficha secretos pelo resultado", async () => {
	server.rolls = [
		{
			...line("r", "mestre", ""),
			message: null,
			kind: "roll",
			is_secret: true,
		},
	];
	server.results = [
		{
			roll_id: "r",
			total: 18,
			details: {
				formula: "1d20+3",
				rolls: [15],
				label: "Emboscada",
				character_id: "lich",
			},
		},
	];
	useRPGStore.setState({
		characters: [{ id: "lich", characterName: "Acererak" } as Character],
	});
	await openAs("mestre");
	expect(await screen.findByText("Acererak")).toBeTruthy();
	expect(await screen.findByText("Emboscada")).toBeTruthy();
	await openAs("ana");
	expect(await screen.findByText("Mestre rolou em segredo")).toBeTruthy();
	expect(screen.queryByText("Emboscada")).toBeNull();
	expect(screen.queryByText("Acererak")).toBeNull();
});
