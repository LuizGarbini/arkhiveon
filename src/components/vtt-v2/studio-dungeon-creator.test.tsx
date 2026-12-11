// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DungeonCreator } from "./studio-dungeon-creator";

vi.mock("./map-canvas", () => ({ MapThumbnail: () => null }));
afterEach(cleanup);

it("mostra o ossuário e abre a cripta com os dois andares conectados", () => {
	const onOpen = vi.fn();
	render(<DungeonCreator onOpen={onOpen} />);
	fireEvent.click(
		screen.getByRole("checkbox", { name: "Gerar ossuário no andar inferior" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Ossuário" }));
	expect(screen.getByText(/Ossuário inferior ·/)).toBeTruthy();
	fireEvent.click(
		screen.getByRole("button", { name: "Abrir os dois andares" }),
	);
	const [upper, [lower]] = onOpen.mock.calls[0];
	expect(upper.id).not.toBe(lower.id);
	expect(upper.doors[0].target).toEqual({ mapId: lower.id });
	expect(lower.doors[0].target).toEqual({ mapId: upper.id });
});
