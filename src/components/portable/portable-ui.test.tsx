// @vitest-environment jsdom
import * as buffer from "node:buffer";
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useImportSession } from "@/lib/portable/import-session";
import { mergeImportedExtras } from "@/lib/portable/imported-extras";
import {
	CAMPAIGN_ID,
	exportFrom,
	GM,
	imageStore,
	openPack,
	seedRows,
	WORLD_ID,
} from "@/lib/portable/portable.fixtures";
import { fakeBackend } from "@/lib/portable/portable-fake-client";
import { useRPGStore } from "@/lib/store";
import type { Campaign, PartyLootItem, Quest } from "@/lib/store/types";
import { CampaignExportCard } from "./campaign-export-card";
import { CampaignImportDialog } from "./campaign-import-dialog";

// O Blob do jsdom não lê os próprios bytes.
vi.stubGlobal("Blob", buffer.Blob);
vi.stubGlobal("File", buffer.File);

const mocks = vi.hoisted(() => ({
	auth: { plan: "pro", planStatus: "ready", storageUsedBytes: 0 },
	client: null as unknown,
	saved: [] as string[],
	images: null as unknown,
}));

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
vi.mock("@/lib/auth", () => ({
	useAuth: () => ({
		user: { id: "a0000000-0000-4000-8000-000000000001" },
		reloadPlan: vi.fn(),
		...mocks.auth,
	}),
}));
vi.mock("@/lib/remote-store", async (original) => ({
	...(await original<typeof import("@/lib/remote-store")>()),
	fetchGlobalTotalCount: async () => 4,
}));
vi.mock("@/lib/portable/browser", async (original) => {
	const images = () => mocks.images as ReturnType<typeof imageStore>;
	return {
		...(await original<typeof import("@/lib/portable/browser")>()),
		requireClient: () => mocks.client,
		readOwnImage: (url: string) => images().read(url),
		isOwnImage: (url: string) => url.startsWith("https://imagens.test/"),
		saveFile: (_: Blob, name: string) => mocks.saved.push(name),
		importDeps: () => ({
			client: mocks.client,
			uploadImage: images().upload,
			removeImage: images().remove,
			uploadInterval: 0,
		}),
	};
});

let backend: ReturnType<typeof fakeBackend>;
let pack: File;
const initial = useImportSession.getState();

beforeEach(async () => {
	backend = fakeBackend(seedRows());
	mocks.client = backend.client;
	mocks.images = imageStore();
	mocks.saved = [];
	mocks.auth = { plan: "pro", planStatus: "ready", storageUsedBytes: 0 };
	const exported = await exportFrom(backend.client, imageStore());
	pack = new File([exported.file], exported.name);
	useImportSession.setState(initial, true);
	useRPGStore.setState({
		worlds: [
			{
				id: WORLD_ID,
				name: "Arquipélago",
				ownerUserId: GM,
				isDefault: false,
				createdAt: 1,
			},
		],
		campaigns: [
			{ id: CAMPAIGN_ID, name: "Farol", worldId: WORLD_ID, myRole: "owner" },
		] as Campaign[],
		loadCampaigns: async () => {},
	});
});
afterEach(cleanup);

const submit = () =>
	screen.findByRole("button", {
		name: "Importar campanha",
	}) as Promise<HTMLButtonElement>;

async function review(file = pack) {
	render(<CampaignImportDialog />);
	useImportSession.getState().show();
	await useImportSession.getState().chooseFile(file);
}

describe("importar campanha", () => {
	it("mostra as contagens reais e importa", async () => {
		await review();
		expect(await screen.findByText("personagens")).toBeTruthy();
		const button = await submit();
		await waitFor(() => expect(button.disabled).toBe(false));
		fireEvent.click(button);
		expect(await screen.findByText(/está pronta/)).toBeTruthy();
		expect(backend.table("campaign_imports")).toHaveLength(1);
	});

	it("explica o arquivo cortado e não grava nada", async () => {
		await review(new File([pack.slice(0, 900)], "cortado.arkhiveon"));
		expect((await screen.findByRole("alert")).textContent).toMatch(
			/cortado\.arkhiveon.*incompleto.*Nada foi gravado/,
		);
		expect(backend.table("campaign_imports")).toHaveLength(0);
	});

	it("sem a migração, confere o arquivo e explica por que não grava", async () => {
		mocks.client = fakeBackend(seedRows(), { migrated: false }).client;
		await review();
		expect((await screen.findByRole("alert")).textContent).toMatch(
			/ainda não está ligada neste servidor/,
		);
		expect((await submit()).disabled).toBe(true);
	});

	it("no plano gratuito, diz o limite antes de começar", async () => {
		mocks.auth.plan = "free";
		useRPGStore.setState({ worlds: [], campaigns: [] });
		// 7 registros do arquivo + 4 que já existem cabem nos 20.
		await review();
		await waitFor(async () => expect((await submit()).disabled).toBe(false));
		useRPGStore.setState({
			worlds: [
				{
					id: WORLD_ID,
					name: "Arquipélago",
					ownerUserId: GM,
					isDefault: false,
					createdAt: 1,
				},
			],
			campaigns: [
				{ id: CAMPAIGN_ID, name: "Farol", worldId: WORLD_ID, myRole: "owner" },
			] as Campaign[],
		});
		expect((await screen.findByRole("alert")).textContent).toMatch(
			/não tem lugar para mais uma campanha/,
		);
	});

	it("sem espaço, importa sem as imagens", async () => {
		mocks.auth = {
			plan: "pro",
			planStatus: "ready",
			storageUsedBytes: 10_000_000_000,
		};
		await review();
		expect(await screen.findByText(/entra sem mapas e retratos/)).toBeTruthy();
		const button = await submit();
		await waitFor(() => expect(button.disabled).toBe(false));
		fireEvent.click(button);
		await screen.findByText(/está pronta/);
		expect(backend.table("campaign_imports")[0].assets).toEqual({});
	});

	it("falha no meio: avisa que ficou incompleta, continua e desfaz", async () => {
		let failures = 1;
		backend.hooks.beforeRpc = (name) =>
			name === "campaign_import_finish" && failures-- > 0
				? { message: "caiu", code: "XX000" }
				: undefined;
		await review();
		const button = await submit();
		await waitFor(() => expect(button.disabled).toBe(false));
		fireEvent.click(button);
		expect(await screen.findByText("A campanha está incompleta")).toBeTruthy();
		fireEvent.click(await screen.findByRole("button", { name: "Continuar" }));
		await screen.findByText(/está pronta/);
		expect(backend.table("campaign_imports")).toHaveLength(1);

		useImportSession.getState().reset();
		fireEvent.click(await screen.findByRole("button", { name: "Desfazer" }));
		fireEvent.click(
			await screen.findByRole("button", { name: "Apagar campanha" }),
		);
		await waitFor(() =>
			expect(backend.table("campaign_imports")).toHaveLength(0),
		);
		expect(backend.table("campaigns").map(({ id }) => id)).toContain(
			CAMPAIGN_ID,
		);
	});
});

describe("exportar campanha", () => {
	it("baixa o arquivo e lista o que ficou de fora", async () => {
		render(<CampaignExportCard campaignId={CAMPAIGN_ID} />);
		fireEvent.click(screen.getByRole("button", { name: "Exportar" }));
		expect(await screen.findByText(/^Pronto:/)).toBeTruthy();
		expect(mocks.saved).toHaveLength(1);
		expect(screen.getByText(/O que ficou fora do arquivo/)).toBeTruthy();
	});

	it("mostra o motivo quando não pode", async () => {
		mocks.client = fakeBackend(seedRows(), { userId: "outra" }).client;
		render(<CampaignExportCard campaignId={CAMPAIGN_ID} />);
		fireEvent.click(screen.getByRole("button", { name: "Exportar" }));
		expect((await screen.findByRole("alert")).textContent).toMatch(
			/Só o mestre/,
		);
	});
});

it("missões e espólios importados voltam sem repetir nem vazar de campanha", () => {
	const quest = { id: "q1", title: "Antiga" } as Quest;
	const loot = (id: string, campaignId?: string) =>
		({ id, name: id, quantity: 1, createdAt: 1, campaignId }) as PartyLootItem;
	const next = mergeImportedExtras(
		{
			quests: [quest],
			partyLoot: [loot("local"), loot("de-outra", "c2")],
		},
		"c1",
		{
			quests: [
				{ ...quest, title: "Guardada" },
				{ ...quest, id: "q2" },
			],
			loot: [loot("novo", "c1")],
		},
	);
	expect(next.quests.map(({ id, title }) => [id, title])).toEqual([
		["q1", "Antiga"],
		["q2", "Antiga"],
	]);
	expect(next.partyLoot.map(({ id }) => id)).toEqual(["local", "novo"]);
});

it("o arquivo exportado pela interface abre de novo", async () => {
	expect((await openPack(pack)).counts.npcs).toBe(1);
});
