// @vitest-environment jsdom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { VTTScene } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { useVTTScenePassages } from "./use-vtt-scene-passages";

const api = vi.hoisted(() => ({ list: vi.fn(), insert: vi.fn() }));
vi.mock("@/lib/supabase", () => ({
	getSupabase: () => ({
		from: () => ({
			select: () => ({ eq: () => ({ order: api.list }) }),
			insert: api.insert,
		}),
	}),
}));

const exterior: VTTScene = {
	id: "exterior",
	campaignId: "mesa",
	name: "Cais",
	gridType: "square",
	gridSize: 70,
	gridColor: "",
	gridOpacity: 0.2,
	gridScaleDistance: 1.5,
	gridScaleUnit: "m",
	gridOffsetX: 0,
	gridOffsetY: 0,
	mapScale: 2,
	width: 1000,
	height: 500,
	fogEnabled: false,
	fogExploration: false,
	isActive: true,
	orderIndex: 0,
};
const interior: VTTScene = {
	...exterior,
	id: "taverna",
	name: "Taverna por dentro",
	isActive: false,
};

function PassageBoard({
	activate,
}: {
	activate?: (id: string) => Promise<void>;
}) {
	const passage = useVTTScenePassages(exterior, activate, true);
	return (
		<>
			<button type="button" onClick={() => passage.place({ x: 500, y: 520 })}>
				Clicar na entrada
			</button>
			{passage.controls}
			{passage.dialog}
			{passage.markers.map((marker) => (
				<button key={marker.id} type="button" onClick={marker.onInspect}>
					{marker.label} {marker.point.x},{marker.point.y}
				</button>
			))}
		</>
	);
}

beforeEach(() => {
	useVTTStore.getState().setScenes([exterior, interior]);
	api.list.mockResolvedValue({
		data: [
			{
				id: "porta",
				scene_id: exterior.id,
				destination_scene_id: interior.id,
				label: "Entrar na taverna",
				x_ratio: 0.25,
				y_ratio: 0.52,
			},
		],
		error: null,
	});
});

afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

it("projeta a passagem na escala da cena e pede confirmação antes de publicar", async () => {
	const activate = vi.fn().mockResolvedValue(undefined);
	render(<PassageBoard activate={activate} />);

	fireEvent.click(
		await screen.findByRole("button", { name: "Entrar na taverna 500,520" }),
	);
	expect(
		screen.getByText("A mesa inteira passará para Taverna por dentro."),
	).toBeTruthy();
	expect(activate).not.toHaveBeenCalled();

	fireEvent.click(screen.getByRole("button", { name: "Levar a mesa" }));
	expect(activate).toHaveBeenCalledExactlyOnceWith(interior.id);
	await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("não busca nem revela destinos na visão do jogador", () => {
	render(<PassageBoard />);
	expect(api.list).not.toHaveBeenCalled();
	expect(screen.queryByRole("button", { name: "Passagens" })).toBeNull();
});

it("salva a entrada em coordenadas proporcionais ao mapa", async () => {
	api.insert.mockImplementation((fields) => ({
		select: () => ({
			single: async () => ({ data: { ...fields, id: "nova" }, error: null }),
		}),
	}));
	render(<PassageBoard activate={vi.fn()} />);

	fireEvent.click(await screen.findByRole("button", { name: "Passagens" }));
	fireEvent.click(
		await screen.findByRole("button", { name: "Marcar passagem" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Clicar na entrada" }));
	fireEvent.click(screen.getByRole("combobox", { name: "Cena de destino" }));
	fireEvent.click(
		await screen.findByRole("option", { name: "Taverna por dentro" }),
	);
	fireEvent.change(screen.getByLabelText("Nome no mapa (opcional)"), {
		target: { value: "Entrada lateral" },
	});
	fireEvent.click(screen.getByRole("button", { name: "Salvar passagem" }));

	expect(api.insert).toHaveBeenCalledExactlyOnceWith({
		scene_id: exterior.id,
		destination_scene_id: interior.id,
		label: "Entrada lateral",
		x_ratio: 0.25,
		y_ratio: 0.52,
	});
	expect(
		await screen.findByRole("button", { name: "Entrada lateral 500,520" }),
	).toBeTruthy();
});
