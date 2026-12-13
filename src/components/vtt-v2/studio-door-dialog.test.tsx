// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DoorDialog } from "./studio-controls";
import { makeMap } from "./studio-model";

afterEach(cleanup);

it.each([false, true])(
	"salva a visibilidade exibida ao editar a entrada (valor inicial %s)",
	(initialVisibility) => {
		const destination = makeMap("Ossuário");
		const onSubmit = vi.fn();
		const onReposition = vi.fn();
		render(
			<DoorDialog
				open
				setOpen={vi.fn()}
				door={{
					id: "escada",
					label: "Descer ao ossuário",
					point: { x: 0.5, y: 0.5 },
					playerVisible: initialVisibility,
					target: { mapId: destination.id },
				}}
				maps={[destination]}
				onSubmit={onSubmit}
				onReposition={onReposition}
			/>,
		);
		const label = screen.getByLabelText<HTMLInputElement>(
			"Nome da entrada (opcional)",
		);
		expect(label.value).toBe("Descer ao ossuário");
		expect(
			screen.getByRole("combobox", { name: "Mapa de destino" }).textContent,
		).toContain("Ossuário");
		fireEvent.change(label, { target: { value: "Escada da capela" } });
		const visibility = screen.getByRole("checkbox", {
			name: "Mostrar a passagem aos jogadores próximos",
		});
		expect(visibility.getAttribute("aria-checked")).toBe(
			String(initialVisibility),
		);
		fireEvent.click(visibility);
		expect(visibility.getAttribute("aria-checked")).toBe(
			String(!initialVisibility),
		);
		fireEvent.click(screen.getByRole("button", { name: "Salvar acesso" }));
		expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
			"Escada da capela",
			{ mapId: destination.id },
			!initialVisibility,
		);

		fireEvent.click(
			screen.getByRole("button", { name: "Reposicionar no mapa" }),
		);
		expect(onReposition).toHaveBeenCalledOnce();
	},
);
