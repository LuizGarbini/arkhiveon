import type {
	Character,
	FamilyRelation,
	FamilyRelationKind,
} from "@/lib/store/types";

/** Onde a pessoa fica em relação a quem está no centro da árvore. */
export type Branch = "above" | "beside" | "below" | "other";

const branchOf: Record<FamilyRelationKind, Branch> = {
	father: "above",
	mother: "above",
	parent: "above",
	guardian: "above",
	sibling: "beside",
	spouse: "beside",
	partner: "beside",
	child: "below",
	relative: "other",
};
/** O mesmo laço visto do outro lado: o pai de alguém tem aí um filho. */
const reverse: Record<FamilyRelationKind, FamilyRelationKind> = {
	father: "child",
	mother: "child",
	parent: "child",
	guardian: "child",
	child: "parent",
	sibling: "sibling",
	spouse: "spouse",
	partner: "partner",
	relative: "relative",
};

export interface Relative {
	person: Character;
	kind: FamilyRelationKind;
	branch: Branch;
	note: string;
	secret: boolean;
}

/**
 * Parentes de uma pessoa, juntando os laços anotados na ficha dela e os que os
 * outros anotaram nas deles. Laço secreto só aparece para quem mestra.
 */
export function relativesOf(
	focus: Character,
	everyone: readonly Character[],
	seesSecrets: boolean,
): Relative[] {
	const byId = new Map(everyone.map((person) => [person.id, person]));
	const found = new Map<string, Relative>();
	const add = (
		person: Character | undefined,
		kind: FamilyRelationKind,
		relation: FamilyRelation,
	) => {
		if (!person || person.id === focus.id || found.has(person.id)) return;
		if (relation.isSecret && !seesSecrets) return;
		found.set(person.id, {
			person,
			kind,
			branch: branchOf[kind],
			note: relation.note?.trim() ?? "",
			secret: relation.isSecret === true,
		});
	};
	for (const relation of focus.familyRelations ?? [])
		add(byId.get(relation.relatedCharacterId), relation.kind, relation);
	for (const person of everyone)
		for (const relation of person.familyRelations ?? [])
			if (relation.relatedCharacterId === focus.id)
				add(person, reverse[relation.kind], relation);
	return [...found.values()];
}
