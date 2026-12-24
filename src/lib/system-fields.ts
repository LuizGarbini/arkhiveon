/**
 * Campos próprios de cada sistema, guardados em `systemFields`. Só dados: o app
 * nativo (`apps/mobile`) lê daqui sem carregar ícones nem o store.
 */
export type CharacterSection =
	| "identity"
	| "abilities"
	| "combat"
	| "personality"
	| "magic"
	| "notes"
	| "sanity"
	| "inventory";

export interface CustomField {
	key: string;
	label: string;
	type: "text" | "textarea" | "number";
	section: CharacterSection;
	hint?: string;
}

export const SYSTEM_FIELDS = {
	vampire: [
		{
			key: "disciplines",
			label: "Disciplinas",
			type: "textarea",
			section: "magic",
		},
		{
			key: "bloodPotency",
			label: "Potência de Sangue (ou Geração)",
			type: "text",
			section: "combat",
		},
		{
			key: "hunger",
			label: "Fome (ou Pontos de Sangue)",
			type: "text",
			section: "combat",
		},
		{
			key: "humanity",
			label: "Humanidade",
			type: "number",
			section: "personality",
		},
	],
	coc: [
		{ key: "luck", label: "Sorte Atual", type: "number", section: "sanity" },
		{
			key: "magicPoints",
			label: "Pontos de Magia",
			type: "number",
			section: "sanity",
		},
		{
			key: "moveRate",
			label: "Taxa de Movimento",
			type: "number",
			section: "combat",
		},
	],
	ordem: [
		{
			key: "nex",
			label: "Nível de Exposição Paranormal (NEX %)",
			type: "number",
			section: "identity",
		},
		{
			key: "prestigio",
			label: "Pontos de Prestígio (PP)",
			type: "number",
			section: "identity",
		},
		{ key: "trilha", label: "Trilha", type: "text", section: "identity" },
		{ key: "origem", label: "Origem", type: "text", section: "identity" },
		{
			key: "pe",
			label: "Pontos de Esforço Atual",
			type: "number",
			section: "sanity",
		},
		{ key: "peMax", label: "PE Máximo", type: "number", section: "sanity" },
		{
			key: "defesa",
			label: "Defesas (Passiva, Esquiva, Bloqueio)",
			type: "text",
			section: "combat",
		},
		{
			key: "poderes",
			label: "Poderes Paranormais",
			type: "textarea",
			section: "magic",
		},
		{ key: "rituais", label: "Rituais", type: "textarea", section: "magic" },
	],
} satisfies Record<string, CustomField[]>;

export const systemFields = (system: string): CustomField[] =>
	(SYSTEM_FIELDS as Record<string, CustomField[]>)[system] ?? [];
