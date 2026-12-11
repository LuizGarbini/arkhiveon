export const DISCOVERY_KIND_LABELS = {
	letter: "Carta",
	treasure: "Tesouro",
	trap: "Armadilha",
} as const;

export type DiscoveryKind = keyof typeof DISCOVERY_KIND_LABELS;

export function discoveryKind(value: unknown): DiscoveryKind {
	return value === "treasure" || value === "trap" ? value : "letter";
}
