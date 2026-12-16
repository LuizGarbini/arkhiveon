import { create } from "zustand";
import type { Spell } from "@/lib/store/types";
import type { useRollStore } from "./roll-store";
import { formatDistance } from "./ruler-path";
import { type Catalog, spellKeyOf } from "./spell-fx/registry";
import type { SpellNotice } from "./spell-fx/store";
import { areaCells, type SpellPlan, spellPlan } from "./spell-plan";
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
	castAt: string;
	/** Moldes que já estavam na mesa: não são desta magia. */
	olderTemplates: ReadonlySet<string>;
	done: boolean;
};

const KEEP = 12;
type SpellFollowState = {
	casts: readonly SpellFollow[];
	/** Área de magia sendo marcada: os moldes viram uma faixa baixa. */
	aim: {
		name: string;
		size: string;
		olderTemplates: ReadonlySet<string>;
	} | null;
};
export const useSpellFollow = create<SpellFollowState>(() => ({
	casts: [],
	aim: null,
}));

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
	useSpellFollow.setState(({ casts }) => ({
		casts: [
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
				castAt: new Date().toISOString(),
				olderTemplates: templateIds(),
				done: false,
			},
		].slice(-KEEP),
	}));
}

export function finishFollow(id: string) {
	useSpellFollow.setState(({ casts }) => ({
		casts: casts.map((cast) =>
			cast.id === id ? { ...cast, done: true } : cast,
		),
	}));
}

const same = (a: string, b: string) =>
	a.trim().toLocaleLowerCase("pt-BR") === b.trim().toLocaleLowerCase("pt-BR");

/** Última magia com este nome nesta cena: completa o molde e o dano da área. */
export function selectFollowByName(sceneId: string | null, name: string) {
	return ({ casts }: Pick<SpellFollowState, "casts">) =>
		casts
			.filter((cast) => cast.sceneId === sceneId && same(cast.plan.name, name))
			.at(-1);
}

export const spellRollLabel = (name: string, part: "Dano" | "Cura") =>
	`${name.slice(0, 80 - part.length - 3)} · ${part}`;

/** Total mais recente rolado para esta magia desde que ela saiu. */
export function selectSpellRoll(label: string, since: string | undefined) {
	return (state: ReturnType<typeof useRollStore.getState>) => {
		if (!since) return undefined;
		// Folga para o relógio deste aparelho adiantado em relação ao servidor.
		const from = Date.parse(since) - 5000;
		// Cópia de ficha rola com o nome da peça depois do rótulo.
		const entry = state.entries
			.filter(
				(item) =>
					(item.label === label || item.label?.startsWith(`${label} ·`)) &&
					Date.parse(item.createdAt) >= from,
			)
			.at(-1);
		return entry && state.results[entry.id]?.total;
	};
}

const templateIds = () => {
	const { placedTemplates, remoteTemplates } = useVTTStore.getState();
	return new Set(
		listedSpellTemplates(placedTemplates, remoteTemplates).map(({ id }) => id),
	);
};

/** O molde já posto na mesa para esta magia. */
export function templateOfSpell(
	name: string,
	olderTemplates: ReadonlySet<string>,
	templates: readonly VTTSpellTemplate[],
) {
	return templates
		.filter(
			({ id, spellName }) =>
				!olderTemplates.has(id) && same(spellName ?? "", name),
		)
		.at(-1);
}

const AREA_NAME: Record<VTTTemplateKind, string> = {
	cone15: "Cone",
	cone60: "Cone",
	cube: "Cubo",
	line: "Linha",
	sphere: "Raio",
};

/** Abre o molde pronto: forma, tamanho e nome já escolhidos, falta tocar no mapa. */
export function aimSpellArea({ area, name }: SpellPlan) {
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
		},
	});
}

export const clearSpellAim = () => useSpellFollow.setState({ aim: null });
