import { describe, expect, it } from "vitest";
import type { Database } from "@/lib/database.types";
import { mapSceneRow } from "./scene-row";
import { toLightLevel } from "./vision";

type Row = Database["public"]["Tables"]["vtt_scenes"]["Row"];
const base = {
	id: "s1",
	campaign_id: "c1",
	name: "Cena",
	map_image_url: null,
	grid_type: "square",
	grid_size: 70,
	grid_color: "#fff",
	grid_opacity: 0.2,
	grid_scale_distance: 1.5,
	grid_scale_unit: "m",
	grid_offset_x: 0,
	grid_offset_y: 0,
	map_scale: 1,
	width: 1000,
	height: 800,
	fog_enabled: true,
	fog_exploration: true,
	light_level: "bright",
	is_active: true,
	order_index: 0,
	folder_id: null,
	created_at: "x",
	updated_at: "x",
} as unknown as Row;

describe("luz da cena na leitura do banco", () => {
	it("penumbra vira dim", () => {
		expect(mapSceneRow({ ...base, light_level: "dim" }).lightLevel).toBe("dim");
	});

	it("escura vira dark; clara vira bright", () => {
		expect(mapSceneRow({ ...base, light_level: "dark" }).lightLevel).toBe(
			"dark",
		);
		expect(mapSceneRow(base).lightLevel).toBe("bright");
	});

	it("cena sem pasta fica na raiz; a coluna acompanha quando existe", () => {
		expect(mapSceneRow(base).folderId).toBeNull();
		expect(mapSceneRow({ ...base, folder_id: "pasta-1" }).folderId).toBe(
			"pasta-1",
		);
		const old = { ...base } as unknown as Record<string, unknown>;
		delete old.folder_id;
		expect(mapSceneRow(old as unknown as Row).folderId).toBeNull();
	});

	it("valor desconhecido ou ausente (linha antiga) é cena clara", () => {
		expect(mapSceneRow({ ...base, light_level: "twilight" }).lightLevel).toBe(
			"bright",
		);
		const old = { ...base } as unknown as Record<string, unknown>;
		old.light_level = undefined;
		expect(mapSceneRow(old as unknown as Row).lightLevel).toBe("bright");
		expect(toLightLevel(null)).toBe("bright");
		expect(toLightLevel(7)).toBe("bright");
		expect(toLightLevel("dark")).toBe("dark");
		expect(toLightLevel("dim")).toBe("dim");
	});
});

it("reconstrói os interiores publicados e descarta valores desconhecidos", () => {
	expect(
		mapSceneRow({ ...base, studio_environment: "tavern" }).studioEnvironment,
	).toBe("tavern");
	expect(
		mapSceneRow({ ...base, studio_environment: "crypt" }).studioEnvironment,
	).toBe("crypt");
	expect(
		mapSceneRow({ ...base, studio_environment: "unknown" }).studioEnvironment,
	).toBeNull();
	expect(mapSceneRow(base).studioEnvironment).toBeNull();
});

it("hydrates independently sized floor relief and rejects invalid placements", () => {
	const cell = { col: 7, row: 10, variant: 0.36, shaded: false };
	const studio_crypt_floor = { columns: 20, rows: 12, cells: [cell] };
	expect(mapSceneRow({ ...base, studio_crypt_floor }).studioCryptFloor).toEqual(
		studio_crypt_floor,
	);
	expect(mapSceneRow(base).studioCryptFloor).toBeUndefined();
	expect(
		mapSceneRow({
			...base,
			studio_crypt_floor: { ...studio_crypt_floor, cells: [cell, cell] },
		}).studioCryptFloor,
	).toBeUndefined();
	expect(
		mapSceneRow({
			...base,
			studio_crypt_floor: {
				...studio_crypt_floor,
				cells: [{ ...cell, row: studio_crypt_floor.rows }],
			},
		}).studioCryptFloor,
	).toBeUndefined();
});

it("lê os sons da cena e do combate, inclusive quando a mesa encerra o encontro", () => {
	const scene = {
		...base,
		ambience_preset: "cave",
		combat_ambience_preset: "tension",
	};
	expect(mapSceneRow({ ...scene, combat_round: 1 })).toMatchObject({
		ambiencePreset: "cave",
		combatAmbiencePreset: "tension",
		combatActive: true,
	});
	expect(mapSceneRow({ ...scene, combat_round: null }).combatActive).toBe(
		false,
	);
});
