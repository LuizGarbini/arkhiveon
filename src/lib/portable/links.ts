import { MARK } from "./format";

const LINK_LISTS: Record<string, string> = {
	entityLinks: "entityId",
	entity_links: "entityId",
	familyRelations: "relatedCharacterId",
};
const SINGLE_LINKS = new Set([
	"campaignItemId",
	"linkedCharacterId",
	"imageAssetId",
	"customTemplateId",
	"claimedByCharacterId",
	"fromItemId",
]);

/**
 * Tira os vínculos que apontam para fora do pacote. `known` diz se uma marca
 * existe aqui; `lost` é chamado a cada vínculo retirado.
 */
export function pruneLinks(
	value: unknown,
	known: (mark: string) => boolean,
	lost: () => void,
): unknown {
	const dangling = (target: unknown) => {
		if (typeof target !== "string" || !target.startsWith("{{")) return false;
		return !known(target);
	};
	if (Array.isArray(value))
		return value.map((item) => pruneLinks(item, known, lost));
	if (!value || typeof value !== "object") return value;
	const next: Record<string, unknown> = {};
	for (const [key, item] of Object.entries(value)) {
		if (SINGLE_LINKS.has(key) && dangling(item)) {
			lost();
			// A ficha de NPC espera texto; os outros campos são opcionais.
			if (key === "linkedCharacterId") next[key] = "";
			continue;
		}
		const target = LINK_LISTS[key];
		const list =
			target && Array.isArray(item)
				? item.filter((link: unknown) => {
						const gone =
							!!link &&
							typeof link === "object" &&
							dangling((link as Record<string, unknown>)[target]);
						if (gone) lost();
						return !gone;
					})
				: item;
		next[key] = pruneLinks(list, known, lost);
	}
	return next;
}

/** Todas as marcas de registro citadas num valor. */
export function marksIn(value: unknown): string[] {
	return JSON.stringify(value).match(MARK) ?? [];
}
