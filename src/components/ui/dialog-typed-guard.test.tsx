// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Dialog, DialogContent, DialogTitle } from "./dialog";

afterEach(cleanup);

function Form({ guarded }: { guarded: boolean }) {
	const [open, setOpen] = useState(true);
	return (
		<>
			<button type="button" onClick={() => setOpen(true)}>
				Abrir
			</button>
			<Dialog
				open={open}
				onOpenChange={setOpen}
				keepTypedOnOutsidePress={guarded}
			>
				<DialogContent>
					<DialogTitle>Nova missão</DialogTitle>
					<input aria-label="Título" />
				</DialogContent>
			</Dialog>
		</>
	);
}

function pressOutside() {
	const backdrop = document.querySelector('[data-slot="dialog-overlay"]');
	if (!backdrop) throw new Error("sem overlay");
	fireEvent.pointerDown(backdrop);
	fireEvent.mouseDown(backdrop);
	fireEvent.pointerUp(backdrop);
	fireEvent.mouseUp(backdrop);
	fireEvent.click(backdrop);
}

function type(text: string) {
	fireEvent.input(screen.getByLabelText("Título"), {
		target: { value: text },
	});
}

describe("Dialog keepTypedOnOutsidePress", () => {
	it("fecha com clique fora enquanto nada foi digitado", () => {
		render(<Form guarded />);
		pressOutside();
		expect(screen.queryByLabelText("Título")).toBeNull();
	});

	it("não fecha com clique fora depois de digitar", () => {
		render(<Form guarded />);
		type("O farol apagado");
		pressOutside();
		expect(screen.getByLabelText<HTMLInputElement>("Título").value).toBe(
			"O farol apagado",
		);
	});

	it("o X e o Esc continuam fechando depois de digitar", () => {
		render(<Form guarded />);
		type("O farol apagado");
		fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
		expect(screen.queryByLabelText("Título")).toBeNull();

		fireEvent.click(screen.getByRole("button", { name: "Abrir" }));
		type("De novo");
		fireEvent.keyDown(screen.getByLabelText("Título"), { key: "Escape" });
		expect(screen.queryByLabelText("Título")).toBeNull();
	});

	it("reabrir começa sem a marca de digitado", () => {
		render(<Form guarded />);
		type("O farol apagado");
		fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
		fireEvent.click(screen.getByRole("button", { name: "Abrir" }));
		pressOutside();
		expect(screen.queryByLabelText("Título")).toBeNull();
	});

	it("sem a opção, o clique fora fecha mesmo com texto", () => {
		render(<Form guarded={false} />);
		type("O farol apagado");
		pressOutside();
		expect(screen.queryByLabelText("Título")).toBeNull();
	});
});
