// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CharacterInventoryModule } from "@/components/character-inventory-module";
import type { Character } from "@/lib/store/types";

afterEach(cleanup);

it("cadastra o ataque da arma na ficha de Ordem e recusa dano inválido", () => {
	const onUpdate = vi.fn();
	render(
		<CharacterInventoryModule
			character={
				{
					id: "c1",
					system: "ordem",
					strength: 2,
					inventoryList: [
						{
							id: "w",
							name: "Katana",
							quantity: 1,
							weightLbs: 0,
							location: "equipped",
							category: "weapon",
						},
					],
				} as unknown as Character
			}
			onUpdateCharacter={onUpdate}
		/>,
	);
	fireEvent.click(screen.getByRole("button", { name: /Editar/ }));
	const damage = screen.getByLabelText("Dano da arma");
	const submit = screen.getByRole("button", { name: "Salvar alterações" });
	fireEvent.change(damage, { target: { value: "dez" } });
	expect(submit.hasAttribute("disabled")).toBe(true);
	fireEvent.change(damage, { target: { value: "1d10" } });
	fireEvent.change(screen.getByLabelText("Crítico a partir de"), {
		target: { value: "19" },
	});
	fireEvent.click(submit);
	expect(onUpdate.mock.calls[0][0].inventoryList[0].ordemWeapon).toEqual({
		damage: "1d10",
		mode: "melee",
		attackBonus: 0,
		critRange: 19,
		critMultiplier: 2,
	});
});

it("conta espaços, não libras, e grava os espaços do item", () => {
	const onUpdate = vi.fn();
	const item = (id: string, extra: object) => ({
		id,
		name: id,
		quantity: 1,
		weightLbs: 9,
		location: "backpack",
		category: "gear",
		...extra,
	});
	const { container } = render(
		<CharacterInventoryModule
			character={
				{
					id: "c1",
					system: "ordem",
					strength: 1,
					inventoryList: [
						item("Mochila", { spaces: 2, quantity: 2 }),
						item("Kit", { description: "Categoria 1\nEspaços: 2" }),
					],
				} as unknown as Character
			}
			onUpdateCharacter={onUpdate}
		/>,
	);
	expect(container.textContent).not.toContain("lbs");
	expect(container.textContent).toMatch(/6\s*\/ 5 espaços/);
	expect(screen.getByText(/^Sobrecarregado/)).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Editar Kit" }));
	const spaces = screen.getByLabelText("Espaços (cada)") as HTMLInputElement;
	expect(spaces.value).toBe("2");
	fireEvent.change(spaces, { target: { value: "0.5" } });
	fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
	expect(onUpdate.mock.calls[0][0].inventoryList[1].spaces).toBe(0.5);
});
