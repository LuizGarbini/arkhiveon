/** Grade da arte, independente dos quadrados configurados para o jogo. */
export const STUDIO_ENVIRONMENT_GRID = {
	crypt: { columns: 24, rows: 16 },
	tavern: { columns: 22, rows: 15 },
} as const;

export type StudioAuthoredEnvironment = keyof typeof STUDIO_ENVIRONMENT_GRID;
export type StudioEnvironment = StudioAuthoredEnvironment | "cavern";

export function isStudioEnvironment(
	value: unknown,
): value is StudioEnvironment {
	return (
		value === "cavern" ||
		(typeof value === "string" && Object.hasOwn(STUDIO_ENVIRONMENT_GRID, value))
	);
}
