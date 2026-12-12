// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createHouseDraft } from "./studio-house";
import { tileAt } from "./studio-model";
import { findStudioRoom } from "./studio-room-furnishing";
import { StudioRoomFurnishingDialog } from "./studio-room-furnishing-dialog";

vi.mock("./map-canvas", () => ({ MapThumbnail: () => null }));
afterEach(cleanup);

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
