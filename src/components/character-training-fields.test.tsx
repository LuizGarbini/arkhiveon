// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { Character } from "@/lib/store/types";
import { CharacterTrainingFields } from "./character-training-fields";

const character = {
	id: "caio",
	trainingList: [
		{ id: "t1", title: "Latim", hoursInvested: 10, targetHours: 100 },
	],
	tempBonusesList: [
		{
			id: "b1",
			title: "Bênção",
			description: "",
			durationDaysOrSessions: 2,
			remainingDaysOrSessions: 2,
		},
	],
} as Character;

const controls = () =>
	screen
		.queryAllByRole("button")
		.map((button) => button.textContent?.trim() ?? "");

describe("treinos e bônus temporários da ficha", () => {
	afterEach(cleanup);

	it("quem edita a ficha vê os controles", () => {
		render(
			<CharacterTrainingFields
				character={character}
				onUpdateCharacter={() => {}}
			/>,
		);
		expect(controls()).toEqual(
			expect.arrayContaining(["Novo Treino", "Novo Buff", "+5h"]),
		);
	});

	it("quem só lê vê a lista, sem adicionar, ajustar nem apagar", () => {
		render(
			<CharacterTrainingFields
				character={character}
				onUpdateCharacter={() => {}}
				canEdit={false}
			/>,
		);
		expect(screen.getByText("Latim")).toBeTruthy();
		expect(screen.getByText("Bênção")).toBeTruthy();
		expect(controls()).toEqual([]);
	});
});
