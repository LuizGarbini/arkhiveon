/**
 * Ícones próprios do Arkhiveon, sem depender de framework: só os caminhos
 * SVG de cada ícone, na grade 24 × 24. É a fonte única; a web monta os
 * componentes em `rpg-icons.ts` e o app (ou qualquer outro cliente) usa os
 * arquivos gerados por `pnpm icons:export` em `docs/icons/rpg/`.
 *
 * Estilo sólido: formas cheias com os detalhes recortados (fill-rule
 * evenodd), cor por currentColor. A marca está nas facetas do d20: cabeças
 * hexagonais, a face triangular, ombros em ângulo.
 */

export type RpgIconAttrs = Record<string, string>;
export type RpgIconNode = ["path", RpgIconAttrs][];

/** Forma cheia; subcaminhos internos viram recortes (evenodd). */
function solid(
	key: string,
	d: string,
	extra: RpgIconAttrs = {},
): ["path", RpgIconAttrs] {
	return [
		"path",
		{
			d,
			fill: "currentColor",
			stroke: "none",
			fillRule: "evenodd",
			key,
			...extra,
		},
	];
}

/** Segunda figura, em tom mais baixo, para dar profundidade. */
const BACK = { fillOpacity: "0.5" };

export const RPG_ICON_NODES = {
	/** Dashboard: o d20 da logo, com a face da frente recortada. */
	RpgDashboard: [
		solid(
			"d20",
			"M12 2.25l8.5 4.9v9.7L12 21.75l-8.5-4.9v-9.7z M12 7.6l4.1 7.1H7.9z",
		),
	] satisfies RpgIconNode,
	/** Personagens: herói facetado, cabeça d20 com a face recortada. */
	RpgHero: [
		solid(
			"head",
			"M12 1.75l4.55 2.63v5.24L12 12.25 7.45 9.62V4.38z M12 4.6l2.05 3.55h-4.1z",
		),
		solid("body", "M4.5 22v-3.25L8.25 14.5h7.5l3.75 4.25V22z"),
	] satisfies RpgIconNode,
	/** NPCs & Criaturas: o herói facetado e uma figura atrás. */
	RpgParty: [
		solid(
			"back-head",
			"M17.25 3l3.03 1.75v3.5L17.25 10l-3.03-1.75v-3.5z",
			BACK,
		),
		solid("back-body", "M17.25 14.5h2l3.25 3.75V22h-5.25z", BACK),
		solid(
			"head",
			"M8.5 2.25l4.1 2.37v4.76L8.5 11.75 4.4 9.38V4.62z M8.5 4.9l1.85 3.2h-3.7z",
		),
		solid("body", "M1.5 22v-3.25L5 14.5h7l3.5 4.25V22z"),
	] satisfies RpgIconNode,
	/** Missões: pergaminho com selo de cera. */
	RpgQuest: [
		solid("roll-top", "M5.5 2.5h13a2 2 0 0 1 0 4h-13a2 2 0 0 1 0-4z"),
		solid(
			"sheet",
			"M5.5 7.5h13v9h-13z M8 9.5h6V11H8z M8 12.5h3.5V14H8z M15.5 12a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 1 0 0-3.5z",
		),
		solid("roll-bottom", "M5.5 17.5h13a2 2 0 0 1 0 4h-13a2 2 0 0 1 0-4z"),
	] satisfies RpgIconNode,
	/** Sessões: ampulheta, com a areia escorrendo. */
	RpgSession: [
		solid("cap-top", "M6 2h12a1.25 1.25 0 0 1 0 2.5H6A1.25 1.25 0 0 1 6 2z"),
		solid(
			"cap-bottom",
			"M6 19.5h12a1.25 1.25 0 0 1 0 2.5H6a1.25 1.25 0 0 1 0-2.5z",
		),
		solid(
			"bulb-top",
			"M7 5.25h10v.5c0 2.4-1.3 4.1-3.2 5.5L12 12.4l-1.8-1.15C8.3 9.85 7 8.15 7 5.75z M9 7c.3 1.2 1.3 2.2 3 3.2 1.7-1 2.7-2 3-3.2z",
		),
		solid(
			"bulb-bottom",
			"M7 18.75h10v-.5c0-2.4-1.3-4.1-3.2-5.5L12 11.6l-1.8 1.15C8.3 14.15 7 15.85 7 18.25z",
		),
	] satisfies RpgIconNode,
	/** Árvore: linhagem, um ancestral ligado a dois descendentes. */
	RpgLineage: [
		[
			"path",
			{
				d: "M12 8v4M6 16v-2a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2",
				strokeWidth: "1.75",
				key: "links",
			},
		],
		solid("root", "M12 2a3 3 0 1 0 0 6 3 3 0 1 0 0-6z"),
		solid("left", "M6 16a3 3 0 1 0 0 6 3 3 0 1 0 0-6z"),
		solid("right", "M18 16a3 3 0 1 0 0 6 3 3 0 1 0 0-6z"),
	] satisfies RpgIconNode,
	/** Visão geral do mundo: orbe sobre o suporte, com um continente recortado. */
	RpgWorld: [
		solid(
			"orb",
			"M12 2.5a7.25 7.25 0 1 0 0 14.5 7.25 7.25 0 1 0 0-14.5z M8.3 10.6c.4-1.9 2.2-2.8 3.6-2 1 .6 2-1 3.5-.2.7 1.5-.2 3.3-2 3.5-1.3.2-1.9-.7-3.1-.3-.9.3-1.8 0-2-1z",
		),
		solid("stand", "M9.4 17.9h5.2l.9 2.1h-7z"),
		solid(
			"base",
			"M7.25 20.5h9.5a.875.875 0 0 1 0 1.75h-9.5a.875.875 0 0 1 0-1.75z",
		),
	] satisfies RpgIconNode,
	/** Facções: flâmula bifurcada com o brasão recortado. */
	RpgBanner: [
		solid("pole", "M5 2h0a1 1 0 0 1 1 1v18a1 1 0 0 1-2 0V3a1 1 0 0 1 1-1z"),
		solid(
			"flag",
			"M7.25 3.5H20l-3.75 4.75L20 13H7.25z M11.75 5.6l2.1 2.65-2.1 2.65-2.1-2.65z",
		),
	] satisfies RpgIconNode,
	/** Mural: quadro de avisos pregado. */
	RpgNoticeBoard: [
		solid("nail", "M12 1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3z"),
		solid(
			"board",
			"M5 5.25h14a2 2 0 0 1 2 2V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7.25a2 2 0 0 1 2-2z M7 9h6v1.6H7z M7 12.3h10v1.6H7z M7 15.6h4v1.6H7z",
		),
	] satisfies RpgIconNode,
	/** Itens: baú com fechadura recortada. */
	RpgChest: [
		solid(
			"lid",
			"M3 10.25V9.5A5.5 5.5 0 0 1 8.5 4h7A5.5 5.5 0 0 1 21 9.5v.75z",
		),
		solid(
			"body",
			"M3 11.75h18V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M12 13.25a1.4 1.4 0 0 0-.7 2.6v2.4h1.4v-2.4a1.4 1.4 0 0 0-.7-2.6z",
		),
	] satisfies RpgIconNode,
	/** Locais: mapa com trilha e o X do destino recortados. */
	RpgMap: [
		solid(
			"map",
			"M2.5 6.25 9 3.5l6 2.5 6.5-2.75v14.5L15 20.5l-6-2.5-6.5 2.75z M5.9 14.9a.9.9 0 1 0 0 1.8.9.9 0 1 0 0-1.8z M8.9 12.4a.9.9 0 1 0 0 1.8.9.9 0 1 0 0-1.8z M13.2 8.3l1.6 1.6 1.6-1.6 1.1 1.1-1.6 1.6 1.6 1.6-1.1 1.1-1.6-1.6-1.6 1.6-1.1-1.1 1.6-1.6-1.6-1.6z",
		),
	] satisfies RpgIconNode,
	/** Lore: tomo com a runa recortada na capa. */
	RpgTome: [
		solid(
			"cover",
			"M7.5 2.5H19.5v13.5h-12A2.5 2.5 0 0 0 5 18.25V5a2.5 2.5 0 0 1 2.5-2.5z M12.25 5.5l2.3 3.3-2.3 3.3-2.3-3.3z",
		),
		solid("pages", "M7.5 17.5h12v4h-12a2 2 0 0 1 0-4z"),
	] satisfies RpgIconNode,
	/** Biblioteca: estante com livros, um inclinado. */
	RpgLibrary: [
		solid(
			"book-1",
			"M5.25 4.5h2.5a.75.75 0 0 1 .75.75V19.5h-4V5.25a.75.75 0 0 1 .75-.75z",
		),
		solid(
			"book-2",
			"M10.25 6.5h2.5a.75.75 0 0 1 .75.75V19.5h-4V7.25a.75.75 0 0 1 .75-.75z",
		),
		solid("book-3", "m14.9 7.9 2.9-.8 3.2 12.2-2.9.8z"),
		solid(
			"shelf",
			"M3.9 20.5h16.2a.875.875 0 0 1 0 1.75H3.9a.875.875 0 0 1 0-1.75z",
		),
	] satisfies RpgIconNode,
	/** Imagens: quadro emoldurado com paisagem. */
	RpgGallery: [
		solid(
			"frame",
			"M5 3.5h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z M5.25 5.75v12.5h13.5V5.75z",
		),
		solid("hills", "M6.5 17l3.5-4.5 3 3 2-2 3 3.5z"),
		solid("moon", "M15.5 7.25a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3z"),
	] satisfies RpgIconNode,
};

export type RpgIconName = keyof typeof RPG_ICON_NODES;
