/** Grade da arte, independente dos quadrados configurados para o jogo. */
export const STUDIO_ENVIRONMENT_GRID = {
	crypt: { columns: 24, rows: 16 },
	tavern: { columns: 22, rows: 15 },
} as const;

export type StudioEnvironment = keyof typeof STUDIO_ENVIRONMENT_GRID;

export function isStudioEnvironment(
	value: unknown,
): value is StudioEnvironment {
	return (
		typeof value === "string" && Object.hasOwn(STUDIO_ENVIRONMENT_GRID, value)
	);
}
