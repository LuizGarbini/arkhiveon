import type { RouteProp } from "@react-navigation/native";
import { useState } from "react";
import type { FamilyRelation, FamilyRelationKind } from "@/lib/store/types";
import { useCampaign } from "../campaign";
import { useEntities, useEntity, useSaveEntity } from "../data";
import { Choices, SwitchField, TextField } from "../fields";
import { type StackParams, useNav } from "../navigation";
import { Button, Empty, SheetFrame, useToast } from "../ui";

const fields = {
	currency: { title: "Dinheiro", placeholder: "120 PO, 35 PP", long: false },
	notes: { title: "Anotações", placeholder: "", long: true },
	equipment: { title: "Equipamento", placeholder: "", long: true },
} as const;

/** Um campo só, sem abrir o formulário inteiro da ficha. */
export function QuickEditScreen({
	route,
}: {
	route: RouteProp<StackParams, "QuickEdit">;
}) {
	const { characterId, field } = route.params;
	const nav = useNav();
	const toast = useToast();
	const { entity: character } = useEntity("character", characterId);
	const { update } = useSaveEntity();
	// Só o que foi digitado fica no estado: a ficha pode chegar depois da tela.
	const [draft, setDraft] = useState<string | null>(null);
	if (!character) return null;
	const value = draft ?? character[field] ?? "";
	const spec = fields[field];
	return (
		<SheetFrame title={spec.title}>
			<TextField
				autoFocus
				label={character.characterName}
				long={spec.long}
				onChange={setDraft}
				placeholder={spec.placeholder}
				value={value}
			/>
			<Button
				label="Salvar"
				onPress={() => {
					nav.goBack();
					if (value !== (character[field] ?? ""))
						void update("character", character, { [field]: value }, true).catch(
							toast.fail,
						);
				}}
			/>
		</SheetFrame>
	);
}

export const relationNames: Record<FamilyRelationKind, string> = {
	father: "Pai",
	mother: "Mãe",
	parent: "Responsável",
	guardian: "Guardião",
	sibling: "Irmão ou irmã",
	child: "Filho ou filha",
	spouse: "Cônjuge",
	partner: "Par",
	relative: "Parente",
};

export function RelationScreen({
	route,
}: {
	route: RouteProp<StackParams, "Relation">;
}) {
	const nav = useNav();
	const toast = useToast();
	const { items } = useEntities("character");
	const { update } = useSaveEntity();
	const character = items.find((c) => c.id === route.params.characterId);
	const related = character?.familyRelations ?? [];
	const others = items.filter(
		(c) =>
			c.id !== character?.id &&
			!related.some((relation) => relation.relatedCharacterId === c.id),
	);
	const [who, setWho] = useState("");
	const [kind, setKind] = useState<FamilyRelationKind>("sibling");
	const [note, setNote] = useState("");
	const [secret, setSecret] = useState(false);
	const { isStaff } = useCampaign();
	if (!character) return null;
	if (others.length === 0)
		return (
			<Empty
				icon="people-outline"
				title="Ninguém para ligar"
				message="Os parentes vêm das fichas da campanha. Crie a ficha deles primeiro."
			/>
		);
	return (
		<SheetFrame title={`Família de ${character.characterName}`}>
			<Choices
				label="Quem"
				onChange={setWho}
				options={others.map((c) => ({
					value: c.id,
					label: c.characterName || "Sem nome",
				}))}
				value={who}
			/>
			<Choices
				label="É"
				onChange={(next) => setKind(next as FamilyRelationKind)}
				options={Object.entries(relationNames).map(([value, label]) => ({
					value,
					label,
				}))}
				value={kind}
			/>
			<TextField
				label="Nota (opcional)"
				onChange={setNote}
				placeholder="Separados na guerra"
				value={note}
			/>
			{isStaff ? (
				<SwitchField
					hint="Os jogadores não veem este laço."
					label="Segredo do mestre"
					onChange={setSecret}
					value={secret}
				/>
			) : null}
			<Button
				disabled={!who}
				label="Adicionar"
				onPress={() => {
					const relation: FamilyRelation = {
						id: crypto.randomUUID(),
						relatedCharacterId: who,
						kind,
						...(note.trim() ? { note: note.trim() } : {}),
						...(secret ? { isSecret: true } : {}),
					};
					nav.goBack();
					void update(
						"character",
						character,
						{ familyRelations: [...related, relation] },
						true,
					).catch(toast.fail);
				}}
			/>
		</SheetFrame>
	);
}
