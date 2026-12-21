// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { useForm } from "react-hook-form";
import { afterEach, expect, it } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import {
	buildCharacterFormDefaults,
	sanitizeCharacterFormValues,
} from "../helpers";
import type { CharacterFormValues } from "../types";
import { IdentityFields } from "./identity-fields";

afterEach(cleanup);

let values: () => CharacterFormValues;

function Form({ level }: { level: number }) {
	const form = useForm<CharacterFormValues>({
		defaultValues: buildCharacterFormDefaults({
			system: "ordem",
			class: "",
			level,
		}),
	});
	values = form.getValues;
	return (
		<ToastProvider>
			<IdentityFields {...form} />
		</ToastProvider>
	);
}

it.each([
	[8, "NEX 40%"],
	[10, "NEX 50%"],
	[20, "NEX 99%"],
])("nível %i mostra %s", (level, nex) => {
	render(<Form level={level} />);
	expect(screen.getByText(nex)).toBeTruthy();
	expect(screen.getByText("Selecione a Classe...")).toBeTruthy();
});

it("trocar o NEX grava o nível e a porcentagem", async () => {
	render(<Form level={8} />);
	const trigger = screen.getByText("NEX 40%").closest("button");
	if (!trigger) throw new Error("campo NEX não encontrado");
	await act(async () => {
		fireEvent.click(trigger);
	});
	const option = await screen.findByRole("option", { name: "NEX 99%" });
	await act(async () => {
		fireEvent.mouseMove(option);
	});
	await act(async () => {
		fireEvent.click(option);
	});
	expect(values().level).toBe(20);
	expect(values().systemFields?.nex).toBe("99");
});

it("ficha nova de Ordem sai com 9 m e nível 1; 0 m digitado fica", () => {
	const base = buildCharacterFormDefaults(
		{ system: "ordem" },
		{ forCreation: true },
	);
	const saved = sanitizeCharacterFormValues(base, { emptyToZero: true });
	expect(saved).toMatchObject({ speed: 9, level: 1 });
	expect(
		sanitizeCharacterFormValues({ ...base, speed: 0 }, { emptyToZero: true })
			.speed,
	).toBe(0);
});
