// @vitest-environment jsdom
import {
	act,
	cleanup,
	createEvent,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOTTOM_SHEET_DRAG_CLOSE_PX, BottomSheet } from "./bottom-sheet";

beforeEach(() => {
	HTMLElement.prototype.setPointerCapture = () => {};
});

afterEach(cleanup);

function drag(handle: HTMLElement, deltaY: number, ms = 1000) {
	const send = (
		kind: "pointerDown" | "pointerMove" | "pointerUp" | "pointerCancel",
		clientY: number,
		at: number,
	) => {
		const event = createEvent[kind](handle, { clientY, pointerId: 1 });
		Object.defineProperty(event, "timeStamp", { value: at });
		fireEvent(handle, event);
	};
	send("pointerDown", 40, 100);
	send("pointerMove", 40 + deltaY, 100 + ms);
	send("pointerUp", 40 + deltaY, 100 + ms);
}

describe("BottomSheet onDismissSave", () => {
	it("arrastar além do limite chama onDismissSave e só então fecha", () => {
		const order: string[] = [];
		render(
			<BottomSheet
				open
				title="Ficha"
				onDismissSave={() => {
					order.push("save");
				}}
				onOpenChange={() => {
					order.push("close");
				}}
			>
				<p>Conteudo</p>
			</BottomSheet>,
		);
		drag(
			screen.getByTestId("bottom-sheet-handle"),
			BOTTOM_SHEET_DRAG_CLOSE_PX + 1,
		);
		expect(order).toEqual(["save", "close"]);
	});

	it("promise rejeitada no arraste não fecha", async () => {
		const onOpenChange = vi.fn();
		render(
			<BottomSheet
				open
				title="Ficha"
				onDismissSave={() => Promise.reject(new Error("rede"))}
				onOpenChange={onOpenChange}
			>
				<p>Conteudo</p>
			</BottomSheet>,
		);
		drag(
			screen.getByTestId("bottom-sheet-handle"),
			BOTTOM_SHEET_DRAG_CLOSE_PX + 1,
		);
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0));
		});
		expect(onOpenChange).not.toHaveBeenCalled();
		expect(screen.getByText("Conteudo")).toBeTruthy();
	});

	it("arrastar até o limite não salva nem fecha", () => {
		const onDismissSave = vi.fn();
		const onOpenChange = vi.fn();
		render(
			<BottomSheet
				open
				title="Ficha"
				onDismissSave={onDismissSave}
				onOpenChange={onOpenChange}
			>
				<p>Conteudo</p>
			</BottomSheet>,
		);
		drag(screen.getByTestId("bottom-sheet-handle"), BOTTOM_SHEET_DRAG_CLOSE_PX);
		expect(onDismissSave).not.toHaveBeenCalled();
		expect(onOpenChange).not.toHaveBeenCalled();
	});

	it("um puxão curto e rápido fecha, um toque tremido não", () => {
		const onOpenChange = vi.fn();
		render(
			<BottomSheet open title="Ficha" onOpenChange={onOpenChange}>
				<input aria-label="Campo" />
			</BottomSheet>,
		);
		// O campo não ganha foco sozinho: levantaria o teclado do telefone.
		expect(document.activeElement).not.toBe(screen.getByLabelText("Campo"));
		const handle = screen.getByTestId("bottom-sheet-handle");
		drag(handle, 10, 5);
		expect(onOpenChange).not.toHaveBeenCalled();
		drag(handle, 48, 60);
		expect(onOpenChange).toHaveBeenCalledWith(false);
	});
});
