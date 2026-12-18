// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createDungeonDraft } from "./studio-dungeon";
import { studioFloorInlays } from "./studio-floor-inlays";
import { createHouseDraft } from "./studio-house";
import { tileAt } from "./studio-model";
import { findStudioRoom } from "./studio-room-furnishing";
import { StudioRoomFurnishingDialog } from "./studio-room-furnishing-dialog";

vi.mock("./map-canvas", () => ({ MapThumbnail: () => null }));
afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

it("salva somente o nome da sala, mantendo a função e a posição da mobília", () => {
	const map = createHouseDraft(4, 159);
	const original = map.roomLabels?.find(({ name }) => name === "Quarto");
	if (!original) throw new Error("Quarto ausente");
	const room = findStudioRoom(map, tileAt(original.point, map));
	if (!room) throw new Error("Sala ausente");
	const onApply = vi.fn();
	render(
		<StudioRoomFurnishingDialog
			map={map}
			room={room}
			onClose={vi.fn()}
			onApply={onApply}
		/>,
	);
	expect(
		(screen.getByLabelText("Nome no mapa") as HTMLInputElement).value,
	).toBe("Quarto");
	expect(screen.queryByLabelText("Mosaico do piso")).toBeNull();
	fireEvent.change(screen.getByLabelText("Nome no mapa"), {
		target: { value: "Quarto de Lira" },
	});
	fireEvent.click(screen.getByRole("button", { name: "Salvar só o nome" }));
	expect(onApply).toHaveBeenCalledOnce();
	const [renamed, notice] = onApply.mock.calls[0];
	expect(notice).toBe("Nome da sala salvo.");
	expect(renamed.props).toBe(map.props);
	expect(renamed.effects).toBe(map.effects);
	expect(renamed.roomLabels).toEqual(
		expect.arrayContaining([{ ...original, name: "Quarto de Lira" }]),
	);
	expect(renamed.roomLabels).toHaveLength(map.roomLabels?.length ?? 0);
});

it("retira só o mosaico da capela sem mover os objetos, as luzes e as outras salas", async () => {
	vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
	const map = createDungeonDraft("crypt", 6, 187);
	const original = map.roomLabels?.find((label) => label.purpose === "chapel");
	if (!original) throw Error("Capela ausente");
	const room = findStudioRoom(map, tileAt(original.point, map));
	if (!room) throw Error("Sala ausente");
	const onApply = vi.fn();
	render(
		<StudioRoomFurnishingDialog
			map={map}
			room={room}
			onClose={vi.fn()}
			onApply={onApply}
		/>,
	);
	fireEvent.keyDown(screen.getByLabelText("Mosaico do piso"), {
		key: "ArrowDown",
	});
	const option = await screen.findByRole("option", { name: "Sem mosaico" });
	fireEvent.mouseMove(option);
	fireEvent.click(option);
	fireEvent.click(
		await screen.findByRole("button", { name: "Salvar só o piso" }),
	);
	expect(onApply).toHaveBeenCalledOnce();
	const [changed] = onApply.mock.calls[0];
	expect(changed.effects).toBe(map.effects);
	expect(changed.props).toBe(map.props);
	expect(changed.roomLabels).toEqual(
		map.roomLabels?.map((label) =>
			label === original ? { ...label, motif: "none" } : label,
		),
	);
	expect(studioFloorInlays(changed)).toHaveLength(
		studioFloorInlays(map).length - 1,
	);
});
