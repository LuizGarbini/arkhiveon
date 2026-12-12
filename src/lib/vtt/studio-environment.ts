/** Grade da arte, independente dos quadrados configurados para o jogo. */
export const STUDIO_ENVIRONMENT_GRID = {
	crypt: { columns: 24, rows: 16, entrance: { x: 4.5, y: 8.5 } },
	tavern: { columns: 22, rows: 15, entrance: { x: 8.5, y: 11.5 } },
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

export function studioEnvironmentLayout(scene: {
	studioEnvironment?: StudioEnvironment | null;
	width: number;
	height: number;
}) {
	const theme = scene.studioEnvironment;
	if (!theme || theme === "cavern") return undefined;
	const grid = STUDIO_ENVIRONMENT_GRID[theme];
	// O upload pode arredondar as dimensões da imagem.
	if (Math.abs(scene.height - (scene.width * grid.rows) / grid.columns) >= 4)
		return undefined;
	return { theme, ...grid };
}

export function studioEntrance(
	scene: Parameters<typeof studioEnvironmentLayout>[0],
) {
	const layout = studioEnvironmentLayout(scene);
	return (
		layout && {
			x: layout.entrance.x / layout.columns,
			y: layout.entrance.y / layout.rows,
		}
	);
}
