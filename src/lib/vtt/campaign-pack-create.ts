import type { VTTScene } from "@/lib/vtt/types";
import type { VTTWall } from "@/lib/vtt/walls";

/** Uma cena de uma campanha pronta: o mapa, a grade e o que acontece ali. */
export interface CampaignPackScene {
	id: string;
	name: string;
	/** Uma frase para o mestre: o que o grupo encontra neste lugar. */
	beat: string;
	/** Imagem pequena da lista. */
	cover: string;
	/** Arte inteira, enviada para a campanha quando a cena é criada. */
	image: string;
	width: number;
	height: number;
	columns: number;
	rows: number;
	walls?: () => VTTWall[];
}

export interface CampaignPack {
	id: string;
	name: string;
	description: string;
	/** Quem fez os mapas e sob qual licença, quando não são do Arkhiveon. */
	credit?: string;
	scenes: readonly CampaignPackScene[];
}

/** Ids de uma tentativa: repetir com os mesmos retoma em vez de duplicar. */
export interface CampaignPackDraft {
	folderId: string;
	sceneIds: Record<string, string>;
	folderDone: boolean;
	done: string[];
}

export function newCampaignPackDraft(
	pack: CampaignPack,
	newId: () => string = () => crypto.randomUUID(),
): CampaignPackDraft {
	return {
		folderId: newId(),
		sceneIds: Object.fromEntries(pack.scenes.map(({ id }) => [id, newId()])),
		folderDone: false,
		done: [],
	};
}

export interface CampaignPackDeps {
	campaignId: string;
	/** `true` quando a campanha ainda não tem cena: a primeira entra em jogo. */
	firstIsActive: boolean;
	createFolder: (input: { id: string; name: string }) => Promise<void>;
	/** Envia a arte para a campanha e devolve o endereço guardado. */
	uploadMap: (scene: CampaignPackScene) => Promise<string>;
	createScene: (scene: Partial<VTTScene>, walls: VTTWall[]) => Promise<void>;
	onProgress?: (done: number, total: number, current: string) => void;
}

/**
 * Cria a pasta e todas as cenas de uma campanha pronta, na ordem. Se algo
 * falhar no meio, o erro sobe e o `draft` guarda o que já foi feito: chamar de
 * novo com o mesmo `draft` continua de onde parou.
 */
export async function createCampaignPack(
	pack: CampaignPack,
	draft: CampaignPackDraft,
	deps: CampaignPackDeps,
): Promise<void> {
	const total = pack.scenes.length;
	if (!draft.folderDone) {
		await deps.createFolder({ id: draft.folderId, name: pack.name });
		draft.folderDone = true;
	}
	for (const [index, scene] of pack.scenes.entries()) {
		if (draft.done.includes(scene.id)) continue;
		deps.onProgress?.(draft.done.length, total, scene.name);
		const mapImageUrl = await deps.uploadMap(scene);
		const walls = (scene.walls?.() ?? []).map((wall) => ({
			...wall,
			id: crypto.randomUUID(),
		}));
		await deps.createScene(
			{
				id: draft.sceneIds[scene.id],
				campaignId: deps.campaignId,
				folderId: draft.folderId,
				name: scene.name,
				mapImageUrl,
				gridType: "square",
				gridSize: Math.round((scene.width / scene.columns) * 1000) / 1000,
				gridOffsetX: 0,
				gridOffsetY: 0,
				gridScaleDistance: 1.5,
				gridScaleUnit: "m",
				width: scene.width,
				height: scene.height,
				isActive: deps.firstIsActive && index === 0,
				fogEnabled: false,
				fogExploration: false,
			},
			walls,
		);
		draft.done.push(scene.id);
	}
	deps.onProgress?.(total, total, "");
}
