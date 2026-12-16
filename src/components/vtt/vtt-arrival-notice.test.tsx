// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useRPGStore } from "@/lib/store";
import type { Campaign, Character } from "@/lib/store/types";
import { useRollStore } from "@/lib/vtt/roll-store";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { VTTArrivalNotice } from "./vtt-arrival-notice";

const sendWhisper = vi.hoisted(() =>
	vi.fn<(input: { recipientIds: string[] }) => Promise<{ ok: boolean }>>(
		async () => ({ ok: true }),
	),
);
vi.mock("@/lib/auth", () => ({
	useAuth: () => ({ user: { id: "jogadora" } }),
}));
vi.mock("@/lib/vtt/feed-sync", () => ({ sendWhisper }));
vi.mock("@/components/ui/toast", () => ({ showToast: vi.fn() }));

const initial = useVTTStore.getState();
const scene = {
	id: "cais",
	campaignId: "mesa",
	name: "Cais",
	isActive: true,
	fogEnabled: true,
	fogExploration: true,
} as VTTScene;
const hero = {
	id: "odila",
	sceneId: "cais",
	layer: "token",
	isHidden: false,
	characterId: "ficha",
} as VTTToken;

const sheet = (id: string, createdBy = "jogadora") =>
	({ id, characterName: `Ficha ${id}`, createdBy }) as Character;

beforeEach(() => {
	sessionStorage.clear();
	localStorage.clear();
	sendWhisper.mockClear();
	useRPGStore.setState({
		activeCampaignId: "mesa",
		isLoadingRemote: false,
		campaigns: [
			{ id: "mesa", ownerId: "mestra", myRole: "viewer" } as Campaign,
		],
		// Com duas fichas, a pessoa escolhe qual entra.
		characters: [sheet("a"), sheet("b")],
	});
	useVTTStore.setState({
		...initial,
		isGM: false,
		tokens: [],
		wallsStatus: "ready",
		lightZonesStatus: "ready",
	});
});
afterEach(cleanup);

const button = () =>
	screen.queryByRole("button", { name: "Escolher personagem" });

test("explica a tela escura e abre a lista de personagens", () => {
	render(<VTTArrivalNotice scene={scene} />);
	const choose = button();
	if (!choose) throw new Error("aviso ausente");
	fireEvent.click(choose);
	expect(useVTTStore.getState().showRosterDrawer).toBe(true);
	expect(button()).toBeNull();
});

test("some quando alguém do grupo entra; peça em outra cena não conta", () => {
	useVTTStore.setState({ tokens: [{ ...hero, sceneId: "farol" }] });
	render(<VTTArrivalNotice scene={scene} />);
	expect(button()).not.toBeNull();
	act(() => useVTTStore.setState({ tokens: [hero] }));
	expect(button()).toBeNull();
});

test("não aparece para o mestre, com as paredes carregando ou sem exploração", () => {
	const { rerender } = render(
		<VTTArrivalNotice scene={{ ...scene, fogExploration: false }} />,
	);
	expect(button()).toBeNull();
	rerender(<VTTArrivalNotice scene={scene} />);
	act(() => useVTTStore.setState({ wallsStatus: "loading" }));
	expect(button()).toBeNull();
	act(() => useVTTStore.setState({ wallsStatus: "ready", isGM: true }));
	expect(button()).toBeNull();
});

test("com uma ficha só, um toque coloca a personagem na chegada", async () => {
	const arrival = {
		...scene,
		width: 400,
		height: 400,
		mapScale: 1,
		gridType: "square",
		gridSize: 50,
		publicationArrival: { x: 0.5, y: 0.5 },
	} as VTTScene;
	useRPGStore.setState({ characters: [sheet("a"), sheet("x", "colega")] });
	const spawn = vi.fn(async () => {});
	render(<VTTArrivalNotice scene={arrival} onSpawnToken={spawn} />);
	await act(async () => {
		fireEvent.click(screen.getByRole("button", { name: "Colocar no mapa" }));
	});
	expect(spawn).toHaveBeenCalledWith(
		expect.objectContaining({ characterId: "a", sceneId: "cais" }),
		expect.any(Array),
	);
});

test("sem ficha, pede uma só ao mestre e avisa quando ela chega", async () => {
	useRollStore.setState({
		members: [
			{ userId: "comestre", role: "editor", handle: "co" },
			{ userId: "colega", role: "viewer", handle: "colega" },
		] as never,
	});
	useRPGStore.setState({ characters: [sheet("x", "colega")] });
	render(<VTTArrivalNotice scene={scene} onSpawnToken={vi.fn()} />);
	await act(async () => {
		fireEvent.click(
			screen.getByRole("button", { name: "Pedir personagem ao mestre" }),
		);
	});
	expect(sendWhisper.mock.calls[0][0].recipientIds.sort()).toEqual([
		"comestre",
		"mestra",
	]);
	expect(screen.queryByRole("button")).toBeNull();
	expect(screen.getByText(/Pedido enviado ao mestre/)).toBeTruthy();
	act(() => useRPGStore.setState({ characters: [sheet("a")] }));
	expect(screen.getByText("Seu personagem chegou: Ficha a")).toBeTruthy();
});

test("com outra campanha aberta, carrega a desta mesa em vez de calar", async () => {
	const switchCampaign = vi.fn(async (id: string) => {
		useRPGStore.setState({ activeCampaignId: id, characters: [sheet("a")] });
	});
	useRPGStore.setState({ activeCampaignId: "outra", switchCampaign });
	render(<VTTArrivalNotice scene={scene} onSpawnToken={vi.fn()} />);
	// As fichas de outra campanha não contam: nada de colocar nem de pedir.
	expect(screen.queryByRole("button", { name: /Pedir|Colocar/ })).toBeNull();
	await act(async () => {
		fireEvent.click(
			screen.getByRole("button", { name: "Carregar meus personagens" }),
		);
	});
	expect(switchCampaign).toHaveBeenCalledWith("mesa");
	expect(button()).not.toBeNull();
});
