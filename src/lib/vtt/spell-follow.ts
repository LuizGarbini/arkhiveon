import { create } from "zustand";
import type { Spell } from "@/lib/store/types";
import { useRollInAir } from "./roll-reveal";
import { type TableFeedEntry, useRollStore } from "./roll-store";
import { formatDistance } from "./ruler-path";
import { type Catalog, spellKeyOf } from "./spell-fx/registry";
import type { SpellNotice } from "./spell-fx/store";
import { areaCells, type SpellPlan, spellPlan } from "./spell-plan";
import { readTab, writeTab } from "./tab-storage";
import {
	listedSpellTemplates,
	type VTTSpellTemplate,
	type VTTTemplateKind,
} from "./template-math";
import { characterStats, tokenCharacter } from "./token-character";
import { useVTTStore } from "./vtt-store";

/**
 * Magias lançadas há pouco, com o que falta resolver. Só existe na tela do
 * mestre, que já lê todas as fichas: nenhum dado novo passa pela rede.
 */
export type SpellFollow = {
	id: string;
	sceneId: string;
	casterTokenId: string;
	casterName: string;
	targetTokenIds: readonly string[];
	plan: SpellPlan;
	/** Ficha da campanha de quem lançou: o dano pode vir rolado por ela. */
	characterId: string | null;
	castAt: string;
	/**
	 * Última rolagem da mesa quando a magia saiu, no relógio do servidor. O dano
	 * desta magia vem depois dela.
	 */
	rollsAfter: string;
	/** Dano rolado por esta magia: nenhuma outra o usa. */
	rollId?: string;
	/** Pedidos de teste que nasceram desta magia. */
	batchIds: readonly string[];
	/** Moldes que já estavam na mesa: não são desta magia. */
	olderTemplates: readonly string[];
	done: boolean;
};

const KEEP = 12;
/** Relógio deste aparelho adiantado ou atrasado em relação ao servidor. */
const CLOCK_SLACK_MS = 5000;
const VALID_MS = 6 * 60 * 60 * 1000;
type SpellFollowState = {
	/** Conta desta aba, para guardar o andamento. */
	userId: string | null;
	casts: readonly SpellFollow[];
	/** Área de magia sendo marcada: os moldes viram uma faixa baixa. */
	aim: {
		name: string;
		size: string;
		olderTemplates: readonly string[];
		/** Dano que quem lançou pode rolar ali mesmo, com a área marcada. */
		damage?: AimDamage;
	} | null;
};
export type AimDamage = { formula: string; characterId: string | null };
export const useSpellFollow = create<SpellFollowState>(() => ({
	userId: null,
	casts: [],
	aim: null,
}));

const storageKey = (userId: string) => `arkhiveon-spell-follow:${userId}`;

/** Recarregar a aba devolve as magias que ainda esperam o mestre. */
export function openSpellFollow(userId: string) {
	watchArrivals();
	if (useSpellFollow.getState().userId === userId) return;
	const stored = readTab(storageKey(userId));
	const casts = Array.isArray(stored)
		? (stored as SpellFollow[]).filter(
				(cast) =>
					cast?.plan?.name && Date.now() - Date.parse(cast.castAt) < VALID_MS,
			)
		: [];
	useSpellFollow.setState((state) => ({
		userId,
		casts: state.userId === null ? [...casts, ...state.casts] : casts,
	}));
}

function setCasts(
	change: (casts: readonly SpellFollow[]) => readonly SpellFollow[],
) {
	const { userId, casts } = useSpellFollow.getState();
	const next = change(casts).slice(-KEEP);
	useSpellFollow.setState({ casts: next });
	if (userId) writeTab(storageKey(userId), next);
}

export function followCast(notice: SpellNotice, catalog: Catalog) {
	const board = useVTTStore.getState();
	if (!board.isGM || board.activeSceneId !== notice.sceneId) return;
	const token = board.tokens.find(({ id }) => id === notice.casterTokenId);
	const character = tokenCharacter(notice.casterTokenId);
	if (!token || !character || !notice.spellKey) return;
	const spell = character.spellsList?.find(
		(item: Spell) => spellKeyOf(catalog, item) === notice.spellKey,
	);
	if (!spell) return;
	const stats = characterStats(character);
	setCasts((casts) => [
		...casts.filter(({ id }) => id !== notice.id),
		{
			id: notice.id,
			sceneId: notice.sceneId,
			casterTokenId: token.id,
			casterName: token.name,
			targetTokenIds: notice.targetTokenIds,
			plan: spellPlan({
				spell,
				slotLevel: notice.slotLevel,
				character,
				dc: stats.spellDc.total,
				attack: stats.spellAttack.total,
			}),
			characterId: token.hasIndependentSheet
				? null
				: (token.characterId ?? null),
			castAt: new Date().toISOString(),
			rollsAfter:
				notice.createdAt ??
				useRollStore.getState().entries.at(-1)?.createdAt ??
				new Date(Date.now() - CLOCK_SLACK_MS).toISOString(),
			batchIds: [],
			olderTemplates: templatesBefore(
				notice.sceneId,
				spell.name,
				casts,
				listedTemplates(),
			),
			done: false,
		},
	]);
}

const patchCast = (id: string, patch: (cast: SpellFollow) => SpellFollow) =>
	setCasts((casts) =>
		casts.map((cast) => (cast.id === id ? patch(cast) : cast)),
	);

/** Nada mais a fazer aqui. Com o lote, o dano segue no pedido de teste. */
export const finishFollow = (id: string, batchId?: string) =>
	patchCast(id, (cast) => ({
		...cast,
		done: true,
		batchIds: batchId ? [...cast.batchIds, batchId] : cast.batchIds,
	}));

/** Este dano é desta magia, mesmo que outra igual já tenha saído. */
export const claimSpellRoll = (id: string, rollId: string) =>
	patchCast(id, (cast) => ({ ...cast, rollId }));

const same = (a: string, b: string) =>
	a.trim().toLocaleLowerCase("pt-BR") === b.trim().toLocaleLowerCase("pt-BR");

type Casts = Pick<SpellFollowState, "casts">;
const named = (
	{ casts }: Casts,
	sceneId: string | null,
	name: string,
): readonly SpellFollow[] =>
	casts.filter(
		(cast) => cast.sceneId === sceneId && same(cast.plan.name, name),
	);

/** Última magia com este nome nesta cena: completa o molde da área. */
export const selectFollowByName =
	(sceneId: string | null, name: string) => (state: Casts) =>
		named(state, sceneId, name).at(-1);

/**
 * A magia que gerou este pedido de teste. Pedido feito por outra tela não traz
 * o vínculo: vale a última magia com o nome lançada até aquele instante, nunca
 * uma que saiu depois.
 */
export const selectFollowOfBatch =
	(batch: {
		scene_id: string;
		batch_id: string;
		label: string;
		created_at: string;
	}) =>
	(state: Casts) => {
		const casts = named(state, batch.scene_id, batch.label);
		return (
			casts.find(({ batchIds }) => batchIds.includes(batch.batch_id)) ??
			casts
				.filter(
					({ castAt, batchIds }) =>
						// Com pedido próprio, a magia não responde por outro.
						!batchIds.length &&
						Date.parse(castAt) <= Date.parse(batch.created_at) + CLOCK_SLACK_MS,
				)
				.at(-1)
		);
	};

export const spellRollLabel = (name: string, part: "Dano" | "Cura") =>
	`${name.slice(0, 80 - part.length - 3)} · ${part}`;

/**
 * A rolagem de dano desta magia: entre ela sair e a próxima igual de quem
 * lançou, sem tomar a que já pertence a outra.
 */
export function spellRollId(
	{ entries }: { entries: readonly TableFeedEntry[] },
	{ casts }: Casts,
	cast: SpellFollow,
	label: string,
): string | undefined {
	if (cast.rollId) return cast.rollId;
	const others = named({ casts }, cast.sceneId, cast.plan.name).filter(
		({ id }) => id !== cast.id,
	);
	const following = others.find(
		(other) =>
			other.casterTokenId === cast.casterTokenId && other.castAt > cast.castAt,
	);
	return entries
		.filter(
			(entry) =>
				// Cópia de ficha rola com o nome da peça depois do rótulo.
				(entry.label === label || entry.label?.startsWith(`${label} ·`)) &&
				Date.parse(entry.createdAt) > (Date.parse(cast.rollsAfter) || 0) &&
				!(
					following &&
					Date.parse(entry.createdAt) > Date.parse(following.rollsAfter)
				) &&
				!(
					entry.characterId &&
					cast.characterId &&
					entry.characterId !== cast.characterId
				) &&
				others.every(({ rollId }) => rollId !== entry.id),
		)
		.at(-1)?.id;
}

/** Total desta magia, depois que os dados param. */
export function useSpellRoll(
	cast: SpellFollow | undefined,
	label: string,
): { total: number | undefined; rolling: boolean } {
	const casts = useSpellFollow((state) => state.casts);
	const rollId = useRollStore((state) =>
		cast ? spellRollId(state, { casts }, cast, label) : undefined,
	);
	const total = useRollStore((state) =>
		rollId ? state.results[rollId]?.total : undefined,
	);
	const rolling = useRollInAir(rollId);
	return { total: rolling ? undefined : total, rolling };
}

const listedTemplates = () => {
	const { placedTemplates, remoteTemplates } = useVTTStore.getState();
	return listedSpellTemplates(placedTemplates, remoteTemplates);
};
const templateIds = () => listedTemplates().map(({ id }) => id);

/** Quando cada área apareceu nesta tela. */
const arrivals = new Map<string, number>();
/** O aviso da magia pode vir bem depois da área, por outro canal. */
const EARLY_AREA_MS = 15_000;

let watching = false;
function watchArrivals() {
	if (watching) return;
	watching = true;
	useVTTStore.subscribe((state, previous) => {
		if (
			state.placedTemplates === previous.placedTemplates &&
			state.remoteTemplates === previous.remoteTemplates
		)
			return;
		const ids = new Set(templateIds());
		for (const id of arrivals.keys()) if (!ids.has(id)) arrivals.delete(id);
		for (const id of ids) if (!arrivals.has(id)) arrivals.set(id, Date.now());
	});
}

/**
 * As áreas que não são da magia que acabou de sair. Quem lança pode marcar a
 * sua antes de o aviso chegar aqui: a recém-chegada com o mesmo nome fica de
 * fora, se não for a de outra magia igual.
 */
export function templatesBefore(
	sceneId: string,
	name: string,
	casts: readonly SpellFollow[],
	templates: readonly VTTSpellTemplate[],
	now = Date.now(),
): string[] {
	const others = named({ casts }, sceneId, name);
	const taken = others.map(
		({ olderTemplates }) =>
			templates.find(
				({ id, spellName }) =>
					same(spellName ?? "", name) && !olderTemplates.includes(id),
			)?.id,
	);
	return templates
		.filter(
			({ id, spellName }) =>
				!same(spellName ?? "", name) ||
				taken.includes(id) ||
				now - (arrivals.get(id) ?? 0) > EARLY_AREA_MS,
		)
		.map(({ id }) => id);
}

/** O molde já posto na mesa para esta magia. */
export function templateOfSpell(
	name: string,
	olderTemplates: readonly string[],
	templates: readonly VTTSpellTemplate[],
) {
	return templates
		.filter(
			({ id, spellName }) =>
				!olderTemplates.includes(id) && same(spellName ?? "", name),
		)
		.at(-1);
}

/** A área desta magia: a marcada depois que a próxima igual saiu é da próxima. */
export function templateOfCast(
	cast: SpellFollow,
	casts: readonly SpellFollow[],
	templates: readonly VTTSpellTemplate[],
) {
	const following = named({ casts }, cast.sceneId, cast.plan.name).find(
		({ id, castAt }) => id !== cast.id && castAt > cast.castAt,
	);
	return templateOfSpell(
		cast.plan.name,
		cast.olderTemplates,
		following
			? templates.filter(({ id }) => following.olderTemplates.includes(id))
			: templates,
	);
}

const AREA_NAME: Record<VTTTemplateKind, string> = {
	cone15: "Cone",
	cone60: "Cone",
	cube: "Cubo",
	line: "Linha",
	sphere: "Raio",
};

/** Abre o molde pronto: forma, tamanho e nome já escolhidos, falta tocar no mapa. */
export function aimSpellArea({ area, name }: SpellPlan, damage?: AimDamage) {
	const board = useVTTStore.getState();
	const scene = board.scenes.find(({ id }) => id === board.activeSceneId);
	if (!area || !scene) return;
	const cells = areaCells(area.meters, scene);
	board.setActiveTemplateKind(area.kind);
	board.setTemplateSizeCells(cells);
	board.setTemplateSpellName(name);
	board.setActiveTool("template");
	useSpellFollow.setState({
		aim: {
			name,
			size: `${AREA_NAME[area.kind]} de ${formatDistance(
				cells * (scene.gridScaleDistance ?? 1.5),
				scene.gridScaleUnit ?? "m",
			)}`,
			olderTemplates: templateIds(),
			damage,
		},
	});
}

export const clearSpellAim = () => useSpellFollow.setState({ aim: null });
