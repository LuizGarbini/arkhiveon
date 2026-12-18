import type { InventoryItem } from "@/lib/store/types";
import { calculateLimiteCarga } from "./calculations";

export const ORDEM_SPACES_MAX = 99;

/** Importações antigas do C.R.I.S. guardavam os espaços só na descrição. */
const SPACES_IN_TEXT = /^Espaços: (\d+(?:[.,]\d+)?)$/m;

/** Espaços de uma unidade. Sem valor cadastrado, um item ocupa 1. */
export function ordemItemSpaces(
	item: Pick<InventoryItem, "spaces" | "description">,
): number {
	const text = SPACES_IN_TEXT.exec(item.description ?? "")?.[1];
	const spaces = Number(item.spaces ?? text?.replace(",", ".") ?? 1);
	return Number.isFinite(spaces)
		? Math.max(0, Math.min(ORDEM_SPACES_MAX, spaces))
		: 1;
}

function totalSpaces(items: readonly InventoryItem[]): number {
	return items.reduce(
		(sum, item) => sum + ordemItemSpaces(item) * (item.quantity || 1),
		0,
	);
}

export interface OrdemLoad {
	used: number;
	stash: number;
	limit: number;
	max: number;
	status: "normal" | "overloaded" | "exceeded";
}

/** Acima do limite o agente fica sobrecarregado; o dobro é o máximo. */
export function ordemLoad(
	inventory: readonly InventoryItem[],
	strength: number,
): OrdemLoad {
	const used = totalSpaces(
		inventory.filter((item) => item.location !== "mount_stash"),
	);
	const stash = totalSpaces(
		inventory.filter((item) => item.location === "mount_stash"),
	);
	const limit = calculateLimiteCarga(strength);
	const max = limit * 2;
	return {
		used,
		stash,
		limit,
		max,
		status: used > max ? "exceeded" : used > limit ? "overloaded" : "normal",
	};
}

export function formatSpaces(spaces: number): string {
	const value = spaces.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
	return `${value} ${spaces === 1 ? "espaço" : "espaços"}`;
}
