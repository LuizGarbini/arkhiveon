// @vitest-environment jsdom
/**
 * Caminho real de `/sheets/new`: tela -> store -> insert no Supabase (falso,
 * com chave primária). Cobre rascunho por conta, envio duplo, falha e reenvio.
 */
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown> & { id: string };
const db = vi.hoisted(() => ({
	rows: new Map<string, Record<string, unknown> & { id: string }>(),
	inserts: 0,
	/** ok | offline (nada grava) | lost (grava, mas a resposta não chega) */
	mode: "ok" as "ok" | "offline" | "lost" | "denied",
	hold: null as Promise<void> | null,
}));
const auth = vi.hoisted(() => ({ userId: "ana" }));

vi.mock("@/lib/auth", () => ({
	useAuth: () => ({
		user: { id: auth.userId },
		session: { user: { id: auth.userId } },
	}),
}));
vi.mock("@tanstack/react-router", () => ({
	Link: ({
		children,
		to,
		params,
		...props
	}: {
		children?: ReactNode;
		to: string;
		params?: Record<string, string>;
	}) => (
		<a
			href={to.replace(/\$(\w+)/g, (_m, key: string) => params?.[key] ?? "")}
			{...props}
		>
			{children}
		</a>
	),
	useNavigate: () => vi.fn(),
	createFileRoute: () => (options: { component: () => ReactNode }) => ({
		options,
	}),
}));
vi.mock("@/lib/supabase", () => {
	const from = (table: string) => ({
		insert: async (row: Row) => {
			if (table !== "characters") return { error: null };
			db.inserts += 1;
			if (db.hold) await db.hold;
			if (db.mode === "offline") throw new TypeError("Failed to fetch");
			if (db.mode === "denied")
				return {
					error: {
						code: "42501",
						message:
							'new row violates row-level security policy for table "characters"',
					},
				};
			if (db.rows.has(row.id))
				return { error: { code: "23505", message: "duplicate key" } };
			db.rows.set(row.id, { ...row, created_at: "t0", updated_at: "t0" });
			if (db.mode === "lost") throw new TypeError("Failed to fetch");
			return { error: null };
		},
		select: () => ({
			eq: (_c: string, id: string) => ({
				maybeSingle: async () => ({
					data: db.rows.get(id) ?? null,
					error: null,
				}),
			}),
		}),
		update: (patch: Partial<Row>) => ({
			eq: (_c: string, id: string) => ({
				eq: (_u: string, updatedAt: string) => ({
					select: async () => {
						const row = db.rows.get(id);
						if (!row || row.updated_at !== updatedAt)
							return { data: [], error: null };
						db.rows.set(id, { ...row, ...patch, updated_at: "t1" });
						return { data: [{ id }], error: null };
					},
				}),
			}),
		}),
	});
	return {
		SUPABASE_TABLES: new Proxy({}, { get: (_t, key) => String(key) }),
		isSupabaseConfigured: () => true,
		getSupabase: () => ({
			from,
			auth: {
				getSession: async () => ({ data: { session: null } }),
				getUser: async () => ({ data: { user: null } }),
			},
		}),
	};
});

import { ToastProvider } from "@/components/ui/toast";
import { useRPGStore } from "@/lib/store";
import type { Campaign, MembershipRole } from "@/lib/store/types";
import { Route } from "@/routes/sheets/new";

const Page = (Route as unknown as { options: { component: () => ReactNode } })
	.options.component;

function open(role: MembershipRole = "owner") {
	useRPGStore.setState({
		campaigns: [
			{
				id: "mesa",
				name: "Mesa",
				description: "",
				ownerId: "ana",
				worldId: "w",
				system: "dnd5e",
				myRole: role,
				createdAt: 1,
			} as Campaign,
		],
		activeCampaignId: "mesa",
		campaignLoadStatus: "ready",
		globalRecordsCount: 0,
	});
	return render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
}

const draftCount = () =>
	Object.keys(localStorage).filter((key) =>
		key.startsWith("arkhiveon:sheet-draft:"),
	).length;

const step = (name: RegExp) =>
	fireEvent.click(screen.getByRole("button", { name }));
const nameInput = () =>
	document.querySelector<HTMLInputElement>('input[name="characterName"]');

function typeName(name: string) {
	step(/^2 ?Essencial|Essencial/);
	const input = nameInput();
	if (!input) throw new Error("campo de nome não encontrado");
	fireEvent.change(input, { target: { value: name } });
}

/** Vai à revisão e espera passar a trava de toque duplo. */
async function goToReview() {
	const now = Date.now();
	const clock = vi.spyOn(Date, "now").mockReturnValue(now);
	step(/Revisão/);
	await screen.findByText("Confira antes de criar");
	clock.mockReturnValue(now + 5_000);
	return clock;
}

describe("criar ficha", () => {
	beforeEach(() => {
		localStorage.clear();
		db.rows.clear();
		db.inserts = 0;
		db.mode = "ok";
		db.hold = null;
		auth.userId = "ana";
		useRPGStore.setState({ characters: [], customTemplates: [] });
	});
	afterEach(() => {
		cleanup();
		vi.restoreAllMocks();
	});

	it("no limite do plano gratuito, avisa já no primeiro passo", () => {
		open();
		expect(screen.queryByText(/limite de 20 registros/i)).toBeNull();
		cleanup();
		open();
		act(() => useRPGStore.setState({ globalRecordsCount: 20 }));
		expect(screen.getByRole("status").textContent).toMatch(
			/limite de 20 registros do plano gratuito/i,
		);
		expect(screen.getByRole("link", { name: "Ver planos" })).toBeTruthy();
		act(() => useRPGStore.setState({ userPlan: "pro" }));
		expect(screen.queryByText(/limite de 20 registros/i)).toBeNull();
		act(() => useRPGStore.setState({ userPlan: "free" }));
	});

	it("um personagem pronto vai direto à revisão e grava a ficha completa", async () => {
		open();
		const now = Date.now();
		const clock = vi.spyOn(Date, "now").mockReturnValue(now);
		step(/Marta Cordame/);
		await screen.findByText("Confira antes de criar");
		expect(screen.getByText("12 / 12")).toBeTruthy();
		clock.mockReturnValue(now + 5_000);
		fireEvent.click(screen.getByRole("button", { name: "Criar ficha" }));
		await screen.findByText("Marta Cordame está na campanha");
		const [saved] = useRPGStore.getState().characters;
		expect(saved).toMatchObject({
			class: "Guerreiro",
			armorClass: 18,
			skillProficiencies: { athletics: "proficient" },
		});
		expect(saved.inventoryList?.[0].name).toBe("Espada longa");
	});

	it("dois cliques criam uma ficha, e os próximos passos só vêm com a confirmação", async () => {
		let release = () => {};
		db.hold = new Promise((resolve) => {
			release = resolve;
		});
		open();
		typeName("Nilo");
		await goToReview();
		const create = screen.getByRole("button", { name: "Criar ficha" });
		const submitForm = create.closest("form");
		fireEvent.click(create);
		fireEvent.click(create);
		if (submitForm) fireEvent.submit(submitForm);
		await waitFor(() => expect(db.inserts).toBe(1));
		expect(screen.queryByText("Nilo está na campanha")).toBeNull();
		expect(useRPGStore.getState().characters).toHaveLength(0);

		await act(async () => release());
		await screen.findByText("Nilo está na campanha");
		expect(db.inserts).toBe(1);
		expect(db.rows.size).toBe(1);
		expect(useRPGStore.getState().characters).toHaveLength(1);
		const id = [...db.rows.keys()][0];
		expect(
			screen.getByRole("link", { name: "Abrir ficha" }).getAttribute("href"),
		).toBe(`/sheets/${id}`);
		expect(
			screen
				.getByRole("link", { name: "Levar para a mesa" })
				.getAttribute("href"),
		).toBe("/campaigns/mesa/vtt");
		expect(draftCount()).toBe(0);
	});

	it("falha mantém o formulário e o rascunho, e tentar de novo salva", async () => {
		db.mode = "offline";
		open();
		typeName("Nilo");
		await goToReview();
		step(/Criar ficha/);
		expect((await screen.findByRole("alert")).textContent).toContain(
			"Sem conexão",
		);
		expect(useRPGStore.getState().characters).toHaveLength(0);
		expect(draftCount()).toBe(1);
		step(/Essencial/);
		expect(nameInput()?.value).toBe("Nilo");

		db.mode = "ok";
		await goToReview();
		step(/Criar ficha/);
		await screen.findByText("Nilo está na campanha");
		expect(db.rows.size).toBe(1);
		expect(draftCount()).toBe(0);
	});

	it("resposta perdida: reenviar não duplica e leva a última edição", async () => {
		db.mode = "lost";
		open();
		typeName("Nilo");
		await goToReview();
		step(/Criar ficha/);
		await screen.findByRole("alert");
		expect(db.rows.size).toBe(1);

		db.mode = "ok";
		typeName("Nilo Passo-Leve");
		await goToReview();
		step(/Criar ficha/);
		await screen.findByText("Nilo Passo-Leve está na campanha");
		expect(db.rows.size).toBe(1);
		expect([...db.rows.values()][0]?.name).toBe("Nilo Passo-Leve");
	});

	it("reenvio não passa por cima de edição feita depois da criação", async () => {
		db.mode = "lost";
		open();
		typeName("Nilo");
		await goToReview();
		step(/Criar ficha/);
		await screen.findByRole("alert");
		const [id, row] = [...db.rows.entries()][0] as [string, Row];
		db.rows.set(id, {
			...row,
			updated_at: "t9",
			data: { ...(row.data as object), characterName: "Nilo do Mestre" },
		});
		db.mode = "ok";
		step(/Tentar de novo/);
		await screen.findByText("Nilo do Mestre está na campanha");
		expect(screen.getByText(/Mantivemos a versão/)).toBeDefined();
		expect(db.rows.size).toBe(1);
	});

	it("sair e voltar oferece retomar com o mesmo id", async () => {
		const first = open();
		typeName("Nilo");
		first.unmount();
		const saved = JSON.parse(
			localStorage.getItem("arkhiveon:sheet-draft:ana:mesa") ?? "{}",
		);
		open();
		expect(screen.getByText("Nilo")).toBeDefined();
		step(/Retomar rascunho/);
		expect(nameInput()?.value).toBe("Nilo");
		await goToReview();
		step(/Criar ficha/);
		await screen.findByText("Nilo está na campanha");
		expect([...db.rows.keys()]).toEqual([saved.characterId]);
	});

	it("rascunho de outra conta não aparece e é apagado do aparelho", () => {
		const first = open();
		typeName("Segredo da Ana");
		first.unmount();
		expect(draftCount()).toBe(1);
		auth.userId = "bia";
		open();
		expect(screen.queryByText("Você tem uma ficha começada")).toBeNull();
		expect(document.body.textContent).not.toContain("Segredo da Ana");
		expect(draftCount()).toBe(0);
	});

	it("descartar apaga o rascunho e abre um formulário limpo", () => {
		const first = open();
		typeName("Nilo");
		first.unmount();
		open();
		step(/Descartar/);
		expect(draftCount()).toBe(0);
		step(/Essencial/);
		expect(nameInput()?.value).toBe("");
	});

	it("rascunho cuja ficha já chegou não é oferecido para reenvio", () => {
		const first = open();
		typeName("Nilo");
		first.unmount();
		const saved = JSON.parse(
			localStorage.getItem("arkhiveon:sheet-draft:ana:mesa") ?? "{}",
		);
		useRPGStore.setState({
			characters: [{ id: saved.characterId, characterName: "Nilo" } as never],
		});
		open();
		expect(screen.getByText("A ficha de Nilo já foi criada")).toBeDefined();
		expect(screen.queryByText("Retomar rascunho")).toBeNull();
	});

	it("toque duplo em Avançar não cria a ficha sem revisão", async () => {
		open();
		typeName("Nilo");
		step(/Detalhes/);
		step(/Avançar/);
		const create = await screen.findByRole("button", { name: "Criar ficha" });
		await act(async () => {
			fireEvent.click(create);
		});
		expect(db.inserts).toBe(0);
	});

	it("recusa do servidor vira mensagem de permissão", async () => {
		db.mode = "denied";
		open("editor");
		typeName("Nilo");
		await goToReview();
		step(/Criar ficha/);
		expect((await screen.findByRole("alert")).textContent).toContain(
			"não tem permissão para criar fichas",
		);
	});

	it("jogador vê o que fazer em vez de um formulário que o servidor recusa", () => {
		open("viewer");
		expect(screen.getByText("Peça sua ficha ao mestre")).toBeDefined();
		expect(screen.queryByText("Avançar")).toBeNull();
	});
});
