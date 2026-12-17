import type { CoinKind, PartyLootItem } from "@/lib/store/types";

const COIN_WORDS: readonly (readonly [RegExp, CoinKind])[] = [
	[/^(pc|cobres?|pe[çc]as? de cobre)$/i, "PC"],
	[/^(pp|pratas?|pe[çc]as? de prata)$/i, "PP"],
	[/^(pe|electros?|electrum|pe[çc]as? de electr(o|um))$/i, "PE"],
	[/^(po|ouros?|moedas? de ouro|pe[çc]as? de ouro)$/i, "PO"],
	[/^(pl|platinas?|pe[çc]as? de platina)$/i, "PL"],
];

const COIN_NAMES: Record<CoinKind, string> = {
	PC: "Peças de cobre",
	PP: "Peças de prata",
	PE: "Peças de electro",
	PO: "Peças de ouro",
	PL: "Peças de platina",
};

/** "40 PO" ou "1.200 peças de ouro" viram moeda; o resto é um item comum. */
export function readCoins(
	text: string,
): { name: string; quantity: number; coin: CoinKind } | null {
	const [, amount, word] =
		/^(\d{1,3}(?:\.\d{3})+|\d{1,8})\s*(\D+)$/.exec(text.trim()) ?? [];
	if (!amount || !word) return null;
	const quantity = Number(amount.replaceAll(".", ""));
	const coin = COIN_WORDS.find(([pattern]) => pattern.test(word.trim()))?.[1];
	return coin && quantity > 0
		? { name: COIN_NAMES[coin], quantity, coin }
		: null;
}

export function lootLabel(
	item: Pick<PartyLootItem, "name" | "coin">,
	quantity: number,
) {
	if (item.coin) return `${quantity.toLocaleString("pt-BR")} ${item.coin}`;
	return quantity > 1 ? `${quantity}x ${item.name}` : item.name;
}

/** Partes iguais; o que não divide fica na mochila. */
export function splitEvenly(quantity: number, people: number) {
	const each = people > 0 ? Math.floor(quantity / people) : 0;
	return { each, left: quantity - each * people };
}
