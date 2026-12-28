import type { StudioCryptFloor } from "@/components/vtt-v2/studio-crypt-floor-layout";
import type { Database } from "@/lib/database.types";
import type { Character, DamageType } from "@/lib/store/types";
import type { VTTAmbience } from "./ambience-audio";
import type { SceneDiscoveryDraft } from "./discovery-sync";
import type { VTTLightSource } from "./light-zones";
import type { VttNote } from "./notes";
import type { StudioEnvironment } from "./studio-environment";
import type { StudioFurniture } from "./studio-furniture";
import type { StudioSurfaceEffect } from "./studio-surface-effects";
import type { StudioWaterBand } from "./studio-water";
import type { TokenFigure } from "./token-figure";
import type { LightLevel } from "./vision";
import type { VTTWall } from "./walls";

type PassageInsert =
	Database["public"]["Tables"]["vtt_scene_passages"]["Insert"];
export type StudioDraftPassage = PassageInsert & { id: string };

export type StudioDraftEnemy = {
	id: string;
	name: string;
	point: { x: number; y: number };
	figure?: TokenFigure;
	/** Ficha pronta (`public/vtt-tokens/<id>.webp`) usada como foto no mapa. */
	portrait?: string;
	hp: number;
	/** Aliado que já começa à vista. Ausente: começa oculto. */
	visible?: true;
	combat?: { armorClass: number; weaponName: string; damageType: DamageType };
};

export type StudioDraftPlay = {
	discoveries: SceneDiscoveryDraft[];
	enemies: StudioDraftEnemy[];
};

export type StudioSceneVisibility = "open" | "manual" | "exploration";

export type StudioDraft = {
	id: string;
	campaignId: string;
	name: string;
	file: File;
	width: number;
	height: number;
	grid: { size: number; visible: boolean };
	environment?: StudioEnvironment;
	cryptFloor?: StudioCryptFloor;
	entryPoint?: { x: number; y: number };
	ambientLight?: LightLevel;
	initialVisibility?: StudioSceneVisibility;
	visibilityConfirmed?: true;
	ambiencePreset?: VTTAmbience;
	arrivalText?: string;
	play?: StudioDraftPlay;
	walls: VTTWall[];
	lights?: VTTLightSource[];
	furniture?: StudioFurniture[];
	water?: StudioWaterBand[];
	surfaceEffects?: StudioSurfaceEffect[];
	adventure?: string;
	guide?: Pick<VttNote, "id" | "title" | "body">;
	/** Heróis prontos da aventura. O id é fixo para a nova tentativa não duplicar. */
	heroes?: StudioDraftHero[];
	linked?: StudioDraft[];
	passages?: StudioDraftPassage[];
	uploaded?: { url: string; width: number; height: number };
};

export type StudioDraftHero = {
	id: string;
	sheet: Partial<Omit<Character, "id" | "createdAt">>;
};

const pendingKey = (campaignId: string) =>
	`arkhiveon:studio-import:${campaignId}`;

export function rememberStudioDraft(campaignId: string, id: string) {
	try {
		sessionStorage.setItem(pendingKey(campaignId), id);
	} catch {
		// A navegação ainda transmite o identificador pela URL.
	}
}

export function pendingStudioDraft(campaignId: string) {
	try {
		return sessionStorage.getItem(pendingKey(campaignId));
	} catch {
		return null;
	}
}

export function forgetStudioDraft(campaignId: string) {
	try {
		sessionStorage.removeItem(pendingKey(campaignId));
	} catch {
		// O armazenamento pode estar indisponível em modo privado.
	}
}

function openDrafts() {
	return new Promise<IDBDatabase>((resolve, reject) => {
		const request = indexedDB.open("arkhiveon-vtt-studio-import", 1);
		request.onupgradeneeded = () =>
			request.result.createObjectStore("drafts", { keyPath: "id" });
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

async function editDraft(run: (store: IDBObjectStore) => void) {
	const db = await openDrafts();
	try {
		await new Promise<void>((resolve, reject) => {
			const transaction = db.transaction("drafts", "readwrite");
			transaction.oncomplete = () => resolve();
			transaction.onabort = () => reject(transaction.error);
			run(transaction.objectStore("drafts"));
		});
	} finally {
		db.close();
	}
}

export function saveStudioDraft(draft: StudioDraft) {
	return editDraft((store) => {
		store.put(draft);
	});
}

export function removeStudioDraft(id: string) {
	return editDraft((store) => {
		store.delete(id);
	});
}

export async function readStudioDraft(id: string, campaignId: string) {
	const db = await openDrafts();
	try {
		const draft = await new Promise<StudioDraft | undefined>(
			(resolve, reject) => {
				const request = db.transaction("drafts").objectStore("drafts").get(id);
				request.onsuccess = () => resolve(request.result);
				request.onerror = () => reject(request.error);
			},
		);
		return draft?.campaignId === campaignId ? draft : null;
	} finally {
		db.close();
	}
}
