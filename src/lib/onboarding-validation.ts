/** Shared validation helpers for Mundo → Campanha onboarding. */

import type { RpgSystem } from "@/lib/store/types";

export const ONBOARDING_MIN_NAME_LENGTH = 2;
export const ONBOARDING_MAX_NAME_LENGTH = 80;
export const ONBOARDING_MAX_DESC_LENGTH = 500;

export function normalizeOnboardingName(value: string): string {
	return value.trim().replace(/\s+/g, " ");
}

export function validateOnboardingName(
	value: string,
	label: string,
): string | null {
	const name = normalizeOnboardingName(value);
	if (!name) return `Informe o ${label}.`;
	if (name.length < ONBOARDING_MIN_NAME_LENGTH) {
		return `O ${label} precisa ter pelo menos ${ONBOARDING_MIN_NAME_LENGTH} caracteres.`;
	}
	if (name.length > ONBOARDING_MAX_NAME_LENGTH) {
		return `O ${label} pode ter no máximo ${ONBOARDING_MAX_NAME_LENGTH} caracteres.`;
	}
	return null;
}

/**
 * Sistemas oferecidos ao criar a primeira mesa. O primeiro é o padrão; os
 * demais sistemas continuam disponíveis nas configurações da campanha.
 */
export const ONBOARDING_SYSTEMS = [
	{ id: "dnd5e", name: "D&D 5ª Edição", tag: "Fantasia 2014" },
	{ id: "dnd2024", name: "D&D 2024", tag: "Fantasia 2024" },
	{ id: "ordem", name: "Ordem Paranormal", tag: "Investigação & Rituais" },
	{ id: "tormenta20", name: "Tormenta 20", tag: "Fantasia BR" },
	{ id: "coc", name: "Call of Cthulhu", tag: "Terror & Sanidade" },
	{ id: "vampire", name: "Vampiro (V5)", tag: "Gótico & Sangue" },
] as const satisfies readonly { id: RpgSystem; name: string; tag: string }[];

export type OnboardingSystem = (typeof ONBOARDING_SYSTEMS)[number]["id"];
