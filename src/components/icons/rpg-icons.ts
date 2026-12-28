import { createLucideIcon } from "lucide-react";
import { RPG_ICON_NODES } from "./rpg-icon-data";

/**
 * Componentes React dos ícones do Arkhiveon. Os desenhos ficam em
 * `rpg-icon-data.ts` (sem framework); aqui eles só viram componentes no
 * formato do lucide (className, cor por currentColor).
 */

/** Dashboard: o d20 da logo, com a face da frente recortada. */
export const RpgDashboard = createLucideIcon(
	"RpgDashboard",
	RPG_ICON_NODES.RpgDashboard,
);

/** Personagens: herói facetado, cabeça d20 com a face recortada. */
export const RpgHero = createLucideIcon("RpgHero", RPG_ICON_NODES.RpgHero);

/** NPCs & Criaturas: o herói facetado e uma figura atrás. */
export const RpgParty = createLucideIcon("RpgParty", RPG_ICON_NODES.RpgParty);

/** Missões: pergaminho com selo de cera. */
export const RpgQuest = createLucideIcon("RpgQuest", RPG_ICON_NODES.RpgQuest);

/** Sessões: ampulheta, com a areia escorrendo. */
export const RpgSession = createLucideIcon(
	"RpgSession",
	RPG_ICON_NODES.RpgSession,
);

/** Árvore: linhagem, um ancestral ligado a dois descendentes. */
export const RpgLineage = createLucideIcon(
	"RpgLineage",
	RPG_ICON_NODES.RpgLineage,
);

/** Visão geral do mundo: orbe sobre o suporte, com um continente recortado. */
export const RpgWorld = createLucideIcon("RpgWorld", RPG_ICON_NODES.RpgWorld);

/** Facções: flâmula bifurcada com o brasão recortado. */
export const RpgBanner = createLucideIcon(
	"RpgBanner",
	RPG_ICON_NODES.RpgBanner,
);

/** Mural: quadro de avisos pregado. */
export const RpgNoticeBoard = createLucideIcon(
	"RpgNoticeBoard",
	RPG_ICON_NODES.RpgNoticeBoard,
);

/** Itens: baú com fechadura recortada. */
export const RpgChest = createLucideIcon("RpgChest", RPG_ICON_NODES.RpgChest);

/** Locais: mapa com trilha e o X do destino recortados. */
export const RpgMap = createLucideIcon("RpgMap", RPG_ICON_NODES.RpgMap);

/** Lore: tomo com a runa recortada na capa. */
export const RpgTome = createLucideIcon("RpgTome", RPG_ICON_NODES.RpgTome);

/** Biblioteca: estante com livros, um inclinado. */
export const RpgLibrary = createLucideIcon(
	"RpgLibrary",
	RPG_ICON_NODES.RpgLibrary,
);

/** Imagens: quadro emoldurado com paisagem. */
export const RpgGallery = createLucideIcon(
	"RpgGallery",
	RPG_ICON_NODES.RpgGallery,
);
