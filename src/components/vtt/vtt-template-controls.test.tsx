// @vitest-environment jsdom

import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { VTTTemplateControls } from "@/components/vtt/vtt-template-controls";
import { useRPGStore } from "@/lib/store";
import { rollOnTable } from "@/lib/vtt/feed-sync";
import { useRollStore } from "@/lib/vtt/roll-store";
import { useSpellFollow } from "@/lib/vtt/spell-follow";
import type { VTTSpellTemplate } from "@/lib/vtt/template-math";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";

vi.mock("@/lib/auth", () => ({
	useAuth: () => ({
		user: { id: "lia", user_metadata: { full_name: "Lia" } },
	}),
}));

vi.mock("@/lib/vtt/feed-sync", async (original) => ({
	...(await original<typeof import("@/lib/vtt/feed-sync")>()),
	rollOnTable: vi.fn(),
}));
vi.mock("@/lib/vtt/roll-reveal", async (original) => ({
	...(await original<typeof import("@/lib/vtt/roll-reveal")>()),
	rollStopped: async () => {},
}));

function mold(
	id: string,
	userId: string,
	userName: string,
	spellName: string,
): VTTSpellTemplate {
	return {
		id,
		kind: "sphere",
		originX: 0,
		originY: 0,
		targetX: 70,
		targetY: 0,
		color: "white",
		userId,
		userName,
		spellName,
	};
}

const initial = useVTTStore.getState();

beforeEach(() => {
	useVTTStore.setState(initial, true);
	useVTTStore.setState({ showTemplateControls: true });
});
afterEach(cleanup);

it("lists the spell name and who placed it, and deletes only the chosen template", () => {
	useVTTStore.setState({
		placedTemplates: [mold("bola", "lia", "Lia", "Bola de Fogo")],
		remoteTemplates: {
			muralha: mold("muralha", "otto", "Otto", "Muralha de Gelo"),
		},
	});
	const remove = vi.fn();
	render(
		<VTTTemplateControls
			onClearTemplates={vi.fn()}
			onRemoveTemplates={remove}
		/>,
	);
	expect(screen.getByText("Bola de Fogo")).toBeTruthy();
	expect(screen.getByText("Lia")).toBeTruthy();
	expect(screen.getByText("Muralha de Gelo")).toBeTruthy();
	expect(screen.getByText("Otto")).toBeTruthy();
	expect(screen.queryByText("otto")).toBeNull();
	expect(
		(
			screen.getByRole("button", {
				name: "Excluir Muralha de Gelo de Otto",
			}) as HTMLButtonElement
		).disabled,
	).toBe(true);
	fireEvent.click(
		screen.getByRole("button", { name: "Excluir Bola de Fogo de Lia" }),
	);
	expect(remove).toHaveBeenCalledWith(["bola"]);
	expect(useVTTStore.getState().placedTemplates).toEqual([]);
	expect(Object.keys(useVTTStore.getState().remoteTemplates)).toEqual([
		"muralha",
	]);
});

it("lets a GM delete someone else's template and clear every template", () => {
	useVTTStore.setState({
		isGM: true,
		placedTemplates: [mold("bola", "lia", "Lia", "Bola de Fogo")],
		remoteTemplates: {
			muralha: mold("muralha", "otto", "Otto", "Muralha de Gelo"),
		},
	});
	const clear = vi.fn();
	render(
		<VTTTemplateControls
			onClearTemplates={clear}
			onRemoveTemplates={vi.fn()}
		/>,
	);
	expect(
		(
			screen.getByRole("button", {
				name: "Excluir Muralha de Gelo de Otto",
			}) as HTMLButtonElement
		).disabled,
	).toBe(false);
	fireEvent.click(screen.getByRole("button", { name: "Limpar moldes (2)" }));
	expect(clear).toHaveBeenCalledWith(["bola", "muralha"]);
	expect(useVTTStore.getState().placedTemplates).toEqual([]);
	expect(useVTTStore.getState().remoteTemplates).toEqual({});
});

it("keeps clear-all on the local templates when the viewer is a player", () => {
	useVTTStore.setState({
		isGM: false,
		isCoGM: false,
		placedTemplates: [mold("bola", "lia", "Lia", "Bola de Fogo")],
		remoteTemplates: {
			muralha: mold("muralha", "otto", "Otto", "Muralha de Gelo"),
		},
	});
	const clear = vi.fn();
	render(<VTTTemplateControls onClearTemplates={clear} />);
	fireEvent.click(screen.getByRole("button", { name: "Limpar moldes (1)" }));
	expect(clear).toHaveBeenCalledWith(["bola"]);
	expect(useVTTStore.getState().placedTemplates).toEqual([]);
	expect(Object.keys(useVTTStore.getState().remoteTemplates)).toEqual([
		"muralha",
	]);
});

it("lista e localiza as miniaturas do molde apenas na visão do mestre", () => {
	const scene = { id: "scene", gridSize: 70 } as VTTScene;
	const token = {
		id: "batedora",
		name: "Batedora",
		sceneId: scene.id,
		layer: "token",
		x: 30,
		y: 30,
		sizeCells: 1,
	} as VTTToken;
	useVTTStore.setState({
		isGM: true,
		scenes: [scene],
		activeSceneId: scene.id,
		tokens: [
			token,
			{ ...token, id: "old", sceneId: "old", name: "Sentinela distante" },
		],
	});
	useVTTStore
		.getState()
		.addPlacedTemplate(mold("bola", "lia", "Lia", "Bola de Fogo"));
	const focus = vi.fn();
	render(
		<VTTTemplateControls onClearTemplates={vi.fn()} onFocusPoint={focus} />,
	);
	expect(screen.getByText("1 miniatura na área do mapa")).toBeTruthy();
	expect(screen.queryByText("Sentinela distante")).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: "Batedora" }));
	expect(focus).toHaveBeenCalledExactlyOnceWith(30, 30);
	act(() => useVTTStore.setState({ isGM: false }));
	expect(
		screen.queryByRole("region", { name: "Miniaturas no molde" }),
	).toBeNull();
});

it("o dano que termina de rolar fecha só a própria mira", async () => {
	type Rolled = Awaited<ReturnType<typeof rollOnTable>>;
	const aim = (name: string, olderTemplates: string[]) => ({
		name,
		size: "Raio de 6 m",
		olderTemplates,
		damage: { formula: "8d6", characterId: null },
	});
	let finish: (rolled: Rolled) => void = () => {};
	vi.mocked(rollOnTable).mockImplementation(
		() =>
			new Promise<Rolled>((resolve) => {
				finish = resolve;
			}),
	);
	useRPGStore.setState({ activeCampaignId: "camp" });
	useRollStore.setState({ status: "ready" });
	useVTTStore.setState({
		activeSceneId: "cena",
		activeTool: "template",
		templateSpellName: "Bola de Fogo",
		placedTemplates: [mold("bola", "lia", "Lia", "Bola de Fogo")],
	});
	useSpellFollow.setState({ aim: aim("Bola de Fogo", []) });
	render(<VTTTemplateControls onClearTemplates={vi.fn()} />);
	const roll = () =>
		fireEvent.click(screen.getByRole("button", { name: "Rolar dano 8d6" }));
	const done = () =>
		act(async () => finish({ ok: true, rollId: "r1" } as Rolled));

	roll();
	const next = aim("Bola de Fogo", ["bola"]);
	act(() => useSpellFollow.setState({ aim: next }));
	await done();
	expect(useSpellFollow.getState().aim).toBe(next);
	expect(screen.getByText("Toque no mapa")).toBeTruthy();

	act(() =>
		useVTTStore.setState((state) => ({
			placedTemplates: [
				...state.placedTemplates,
				mold("outra", "lia", "Lia", "Bola de Fogo"),
			],
		})),
	);
	roll();
	await done();
	expect(useSpellFollow.getState().aim).toBeNull();
});
