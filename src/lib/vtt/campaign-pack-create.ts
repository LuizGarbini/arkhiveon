import { READY_TOKENS, readyTokenName } from "@/lib/vtt/ready-tokens";
import type { StudioDraftPlay } from "@/lib/vtt/studio-draft";
import type { VTTScene } from "@/lib/vtt/types";
import type { VTTWall } from "@/lib/vtt/walls";

/** Quem já está na cena quando ela é criada. */
export interface CampaignPackCast {
	/** Ficha pronta que dá a imagem (`public/vtt-tokens/<id>.webp`). */
	token: string;
	/** Nome no mapa; sem ele, vale o nome da ficha. */
	name?: string;
	/** Casa do mapa, contando da esquerda e do alto, a partir de 0. */
	at: readonly [column: number, row: number];
	hp: number;
	/** Inimigo: começa escondido dos jogadores, o mestre revela. */
	enemy?: true;
	/** Quem é e o que quer; com isto o personagem ganha ficha própria. */
	about?: string;
}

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
	/** Frase que a mesa lê ao chegar. Não entrega segredos. */
	arrivalText?: string;
	/** Só para o mestre: o segredo ou o gancho do lugar. */
	hook?: string;
	cast?: readonly CampaignPackCast[];
}

export interface CampaignPack {
	id: string;
	name: string;
	description: string;
	/** Quem fez os mapas e sob qual licença, quando não são do Arkhiveon. */
	credit?: string;
	/** Faixa de nível sugerida; sem ela, serve a qualquer nível. */
	levels?: readonly [number, number];
	/** Uma linha para o cartaz. */
	tagline?: string;
	/** Imagem do cartaz; sem ela, a capa da primeira cena. */
	cover?: string;
	/** A história em parágrafos, sem entregar o final aos jogadores. */
	synopsis?: readonly string[];
	/** Fichas prontas do grupo, postas na primeira cena para os jogadores. */
	heroes?: { tokens: readonly string[]; at: readonly [number, number] };
	scenes: readonly CampaignPackScene[];
}

/** Elenco de uma cena, com os heróis do grupo quando é a primeira. */
export function campaignPackCast(
	pack: CampaignPack,
	scene: CampaignPackScene,
): readonly CampaignPackCast[] {
	const heroes = pack.heroes;
	const party =
		heroes && pack.scenes[0]?.id === scene.id
			? heroes.tokens.map((token, index) => ({
					token,
					at: [heroes.at[0] + index, heroes.at[1]] as const,
					hp: READY_TOKENS.find(({ id }) => id === token)?.hp ?? 20,
				}))
			: [];
	return [...(scene.cast ?? []), ...party];
}

/** Ids de uma tentativa: repetir com os mesmos retoma em vez de duplicar. */
/** Uma ficha da campanha, guardada nas Notas do mestre. */
export interface CampaignPackNote {
	/** Estável dentro da campanha: repetir a criação não duplica a ficha. */
	key: string;
	title: string;
	body: string;
}

const castName = (member: CampaignPackCast) =>
	member.name ?? readyTokenName(member.token);

/**
 * As fichas que acompanham a campanha: um guia, uma por lugar e uma para
 * cada personagem com descrição. São do mestre; os jogadores não as leem.
 */
export function campaignPackNotes(pack: CampaignPack): CampaignPackNote[] {
	const guide = [
		...(pack.synopsis ?? [pack.description]),
		pack.levels
			? `Níveis ${pack.levels[0]} a ${pack.levels[1]}.`
			: "Serve a qualquer nível.",
		...(pack.heroes
			? [
					`Heróis prontos na primeira cena: ${pack.heroes.tokens.map(readyTokenName).join(", ")}.`,
				]
			: []),
		`Cenas:\n${pack.scenes.map((scene) => `- ${scene.name}: ${scene.beat}`).join("\n")}`,
		...(pack.credit ? [pack.credit] : []),
	];
	const places = pack.scenes.map((scene) => {
		const cast = scene.cast ?? [];
		const list = (title: string, members: readonly CampaignPackCast[]) =>
			members.length
				? [
						`${title}:\n${members
							.map((member) =>
								member.about
									? `- ${castName(member)}: ${member.about}`
									: `- ${castName(member)} (${member.hp} PV)`,
							)
							.join("\n")}`,
					]
				: [];
		return {
			key: `lugar:${scene.id}`,
			title: `Lugar · ${scene.name}`,
			body: [
				scene.beat,
				...(scene.arrivalText ? [`Ao chegar: "${scene.arrivalText}"`] : []),
				...(scene.hook ? [`Para o mestre: ${scene.hook}`] : []),
				...list(
					"À vista",
					cast.filter((member) => !member.enemy),
				),
				...list(
					"Escondidos até você revelar",
					cast.filter((member) => member.enemy),
				),
			].join("\n\n"),
		};
	});
	const people = new Map<string, CampaignPackNote>();
	for (const scene of pack.scenes) {
		for (const member of scene.cast ?? []) {
			if (!member.about) continue;
			const name = castName(member);
			const known = people.get(name);
			if (known) {
				known.body += `\nTambém em: ${scene.name}.`;
				continue;
			}
			people.set(name, {
				key: `npc:${name}`,
				title: `${member.enemy ? "Inimigo" : "NPC"} · ${name}`,
				body: `${member.about}\n\n${member.hp} PV. Aparece em: ${scene.name}.`,
			});
		}
	}
	return [
		{
			key: "guia",
			title: `${pack.name} · guia do mestre`,
			body: guide.join("\n\n"),
		},
		...places,
		...people.values(),
	];
}

export interface CampaignPackDraft {
	folderId: string;
	sceneIds: Record<string, string>;
	/** Ids das peças de cada cena, na ordem de `campaignPackCast`. */
	castIds: Record<string, string[]>;
	/** Id de cada ficha, pela chave de `campaignPackNotes`. */
	noteIds: Record<string, string>;
	notesDone: string[];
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
		castIds: Object.fromEntries(
			pack.scenes.map((scene) => [
				scene.id,
				campaignPackCast(pack, scene).map(() => newId()),
			]),
		),
		noteIds: Object.fromEntries(
			campaignPackNotes(pack).map(({ key }) => [key, newId()]),
		),
		notesDone: [],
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
	createScene: (
		scene: Partial<VTTScene>,
		walls: VTTWall[],
		play?: StudioDraftPlay,
	) => Promise<void>;
	/** Guarda uma ficha nas Notas do mestre; sem isto, a campanha vem sem fichas. */
	saveNote?: (note: {
		id: string;
		title: string;
		body: string;
	}) => Promise<void>;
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
		const cast = campaignPackCast(pack, scene);
		const play: StudioDraftPlay | undefined = cast.length
			? {
					discoveries: [],
					enemies: cast.map((member, at) => ({
						id: draft.castIds[scene.id][at],
						name: member.name ?? readyTokenName(member.token),
						point: {
							x: (member.at[0] + 0.5) / scene.columns,
							y: (member.at[1] + 0.5) / scene.rows,
						},
						portrait: member.token,
						hp: member.hp,
						...(!member.enemy && { visible: true as const }),
					})),
				}
			: undefined;
		await deps.createScene(
			{
				id: draft.sceneIds[scene.id],
				campaignId: deps.campaignId,
				folderId: draft.folderId,
				name: scene.name,
				...(scene.arrivalText && { arrivalText: scene.arrivalText }),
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
			play,
		);
		draft.done.push(scene.id);
	}
	if (deps.saveNote) {
		// As notas aparecem da mais recente para a mais antiga: o guia vai por último.
		for (const note of campaignPackNotes(pack).reverse()) {
			if (draft.notesDone.includes(note.key)) continue;
			deps.onProgress?.(total, total, "fichas do mestre");
			await deps.saveNote({
				id: draft.noteIds[note.key],
				title: note.title,
				body: note.body,
			});
			draft.notesDone.push(note.key);
		}
	}
	deps.onProgress?.(total, total, "");
}
