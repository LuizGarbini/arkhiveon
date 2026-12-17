export const aimStatusLabels = {
	normal: "Em alcance",
	long: "Longo alcance",
	outside: "Fora do alcance",
	blocked: "Bloqueado",
	unknown: "Mira livre",
} as const;

export type StudioAimStatus = keyof typeof aimStatusLabels;
