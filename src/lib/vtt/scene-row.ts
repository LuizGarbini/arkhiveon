import type { Database } from "@/lib/database.types";
import { readAmbiencePreset } from "./ambience-audio";
import { readStudioCryptFloor } from "./studio-crypt-floor";
import { isStudioEnvironment } from "./studio-environment";
import { readStudioFurniture } from "./studio-furniture";
import { readStudioSurfaceEffects } from "./studio-surface-effects";
import { readStudioWater } from "./studio-water";
import { readTokenFigure } from "./token-figure";
import type {
	VTTAura,
	VTTFogPath,
	VTTFogState,
	VTTGridScaleUnit,
	VTTGridType,
	VTTLayer,
	VTTScene,
	VTTSceneFolder,
	VTTToken,
} from "./types";
import { toLightLevel } from "./vision";

function isSceneRatio(value: unknown): value is number {
	return typeof value === "number" && value >= 0 && value <= 1;
}

export function mapSceneRow(
	row: Database["public"]["Tables"]["vtt_scenes"]["Row"],
): VTTScene {
	const {
		arrival_x_ratio: x,
		arrival_y_ratio: y,
		studio_entry_x_ratio: entryX,
		studio_entry_y_ratio: entryY,
	} = row;
	const publicationArrival =
		isSceneRatio(x) && isSceneRatio(y) ? { x, y } : undefined;
	return {
		id: row.id,
		campaignId: row.campaign_id,
		name: row.name,
		...(row.arrival_text && { arrivalText: row.arrival_text }),
		mapImageUrl: row.map_image_url,
		ambiencePreset: readAmbiencePreset(row.ambience_preset),
		combatAmbiencePreset: readAmbiencePreset(row.combat_ambience_preset),
		combatActive: typeof row.combat_round === "number" && row.combat_round > 0,
		publicationArrival,
		studioEntryPoint:
			isSceneRatio(entryX) && isSceneRatio(entryY)
				? { x: entryX, y: entryY }
				: undefined,
		studioEnvironment: isStudioEnvironment(row.studio_environment)
			? row.studio_environment
			: null,
		studioCryptFloor: readStudioCryptFloor(row.studio_crypt_floor),
		studioFurniture: readStudioFurniture(row.studio_furniture),
		studioWater: readStudioWater(row.studio_water),
		studioSurfaceEffects: readStudioSurfaceEffects(row.studio_surface_effects),
		gridType: row.grid_type as VTTGridType,
		gridSize: row.grid_size,
		gridColor: row.grid_color,
		gridOpacity: row.grid_opacity,
		gridScaleDistance: row.grid_scale_distance,
		gridScaleUnit: row.grid_scale_unit as VTTGridScaleUnit,
		gridOffsetX: row.grid_offset_x ?? 0,
		gridOffsetY: row.grid_offset_y ?? 0,
		mapScale: row.map_scale ?? 1,
		width: row.width,
		height: row.height,
		fogEnabled: row.fog_enabled,
		fogExploration: row.fog_exploration,
		lightLevel: toLightLevel(row.light_level),
		isActive: row.is_active,
		orderIndex: row.order_index,
		folderId: row.folder_id ?? null,
		createdAt: row.created_at,
		updatedAt: row.updated_at,
	};
}

export function mapFogRow(
	row: Database["public"]["Tables"]["vtt_fog_states"]["Row"],
): VTTFogState {
	return {
		id: row.id,
		sceneId: row.scene_id,
		revealedPaths: Array.isArray(row.revealed_paths)
			? (row.revealed_paths as unknown as VTTFogPath[])
			: [],
		updatedAt: row.updated_at,
	};
}

export function mapFolderRow(
	row: Database["public"]["Tables"]["vtt_scene_folders"]["Row"],
): VTTSceneFolder {
	return {
		id: row.id,
		campaignId: row.campaign_id,
		name: row.name,
		orderIndex: row.order_index,
		createdAt: row.created_at,
	};
}
export function mapTokenRow(
	row: Database["public"]["Tables"]["vtt_tokens"]["Row"],
): VTTToken {
	return {
		id: row.id,
		sceneId: row.scene_id,
		characterId: row.character_id,
		...(row.has_independent_sheet ? { hasIndependentSheet: true } : {}),
		npcId: row.npc_id,
		name: row.name,
		avatarUrl: row.avatar_url,
		figure: readTokenFigure(row.miniature_style),
		layer: row.layer as VTTLayer,
		x: Number(row.x),
		y: Number(row.y),
		sizeCells: Number(row.size_cells),
		rotation: Number(row.rotation || 0),
		hpCurrent: row.hp_current,
		hpMax: row.hp_max,
		tempHp: row.temp_hp ?? 0,
		elevation: Number(row.elevation || 0),
		conditions: (row.conditions as unknown as string[]) || [],
		auras: (row.auras as unknown as VTTAura[]) || [],
		visionRange: Number(row.vision_range || 0),
		isLocked: row.is_locked,
		isHidden: row.is_hidden,
		controlledBy: (row.controlled_by as unknown as string[]) || [],
		createdAt: row.created_at,
		updatedAt: row.updated_at,
	};
}
