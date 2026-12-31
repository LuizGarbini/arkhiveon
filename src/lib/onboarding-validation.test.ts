import { describe, expect, it } from "vitest";
import {
	normalizeOnboardingName,
	ONBOARDING_MAX_NAME_LENGTH,
	ONBOARDING_SYSTEMS,
	validateOnboardingName,
} from "./onboarding-validation";
import { RPG_SYSTEMS } from "./store/types";

describe("normalizeOnboardingName", () => {
	it("trims and collapses whitespace", () => {
		expect(normalizeOnboardingName("  Faerûn   Primordial  ")).toBe(
			"Faerûn Primordial",
		);
	});
});

describe("validateOnboardingName", () => {
	it("rejects empty names", () => {
		expect(validateOnboardingName("   ", "nome do Mundo")).toBe(
			"Informe o nome do Mundo.",
		);
	});

	it("rejects too-short names", () => {
		expect(validateOnboardingName("A", "nome do Mundo")).toMatch(/pelo menos/);
	});

	it("accepts a normal name", () => {
		expect(validateOnboardingName("Faerûn", "nome do Mundo")).toBeNull();
	});

	it("rejects overly long names", () => {
		expect(
			validateOnboardingName(
				"x".repeat(ONBOARDING_MAX_NAME_LENGTH + 1),
				"nome da campanha",
			),
		).toMatch(/no máximo/);
	});
});

describe("ONBOARDING_SYSTEMS", () => {
	it("começa pelo sistema padrão da campanha", () => {
		expect(ONBOARDING_SYSTEMS[0].id).toBe("dnd5e");
	});

	it("só oferece sistemas que o app conhece, sem repetir", () => {
		const known = new Set(RPG_SYSTEMS.map(({ value }) => value));
		const ids = ONBOARDING_SYSTEMS.map(({ id }) => id);
		expect(ids.every((id) => known.has(id))).toBe(true);
		expect(new Set(ids).size).toBe(ids.length);
		expect(ids).toContain("ordem");
	});
});
