// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useForm, useWatch } from "react-hook-form";
import { afterEach, expect, it } from "vitest";
import { SYSTEM_CONFIG } from "@/lib/systems";
import type { CharacterFormValues } from "../types";
import { SkillsFields } from "./skills-fields";

afterEach(cleanup);

function Form() {
	const { control, setValue } = useForm<CharacterFormValues>({
		defaultValues: {
			system: "ordem",
			customFields: { nex: 40, pericias: { Luta: 10 } },
		},
	});
	const saved = useWatch({ control, name: "customFields" });
	return (
		<>
			<SkillsFields
				control={control}
				setValue={setValue}
				config={SYSTEM_CONFIG.ordem}
			/>
			<output>{JSON.stringify(saved)}</output>
		</>
	);
}

it("ficha de Ordem edita as perícias de Ordem, não as de D&D", () => {
	render(<Form />);
	expect(screen.queryByText("Arcanismo")).toBeNull();
	const luta = screen.getByLabelText("Bônus de Luta") as HTMLInputElement;
	expect(luta.value).toBe("10");
	fireEvent.change(luta, { target: { value: "15" } });
	fireEvent.change(screen.getByLabelText("Bônus de Crime"), {
		target: { value: "5" },
	});
	expect(JSON.parse(screen.getByRole("status").textContent ?? "")).toEqual({
		nex: 40,
		pericias: { Luta: 15, crime: 5 },
	});
});
