import type { RouteProp } from "@react-navigation/native";
import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import {
	calculateAbilityModifier,
	calculateProficiencyBonus,
	characterAttributeScore,
} from "@/core/rules";
import { DND5E_SKILLS } from "@/core/rules/dnd5e-skills";
import { characterDefaults } from "@/lib/character-defaults";
import type { Character, InventoryItem, RpgSystem } from "@/lib/store/types";
import { systemAttributes, systemSpeedUnit } from "@/lib/system-attributes";
import { useCampaign } from "../campaign";
import { isDnd5, signed } from "../character";
import {
	useCanDelete,
	useEntities,
	useEntity,
	useItemsById,
	useSaveEntity,
} from "../data";
import { type FieldSpec, kinds, read } from "../entities";
import {
	Choices,
	Fields,
	FormFrame,
	NumberField,
	SwitchField,
	TextField,
	type Values,
} from "../fields";
import { type StackParams, useNav } from "../navigation";
import { color, font, gutter, radius, text } from "../theme";
import {
	Button,
	Empty,
	IconButton,
	Stepper,
	Touchable,
	tap,
	useToast,
} from "../ui";

/** Guarda só o que a pessoa mudou, para não sobrescrever o resto da mesa. */
function useDraft(base: object) {
	const [patch, setPatch] = useState<Values>({});
	return {
		values: { ...base, ...patch } as Values,
		patch,
		dirty: Object.keys(patch).length > 0,
		set: (key: string, value: unknown) =>
			setPatch((current) => ({ ...current, [key]: value })),
	};
}

export function FormScreen({
	route,
}: {
	route: RouteProp<StackParams, "Form">;
}) {
	const { kind, id } = route.params;
	const spec = kinds[kind];
	const nav = useNav();
	const toast = useToast();
	const { active, isStaff, isWorldStaff } = useCampaign();
	const staff = kind === "session" ? isStaff : isWorldStaff;
	const query = useEntities(kind);
	const current = id ? query.items.find((item) => item.id === id) : undefined;
	const { create, update } = useSaveEntity();
	const [base] = useState(() =>
		kind === "session"
			? {
					number:
						Math.max(
							0,
							...query.items.map((item) => Number(read(item, "number")) || 0),
						) + 1,
					date: new Date().toLocaleDateString("pt-BR"),
				}
			: {},
	);
	const { values, patch, dirty, set } = useDraft(
		current ?? { ...spec.defaults, ...base },
	);
	const steps = spec.steps
		.map((step) => ({
			...step,
			fields: step.fields.filter((field) => staff || !field.staffOnly),
		}))
		.filter((step) => step.fields.length > 0);
	const [step, setStep] = useState(steps[0]?.title ?? "");
	const [busy, setBusy] = useState(false);

	if (!active || (id && !current)) return null;
	const title = read(values, spec.titleKey);
	const shown = steps.find((s) => s.title === step) ?? steps[0];
	const secret =
		kind === "npc"
			? read(values, "visibility") === "master_secret" ||
				read(values, "share") === "staff"
			: read(values, "visibility") === "master_secret";

	async function save() {
		setBusy(true);
		try {
			if (current) {
				if (dirty) await update(kind, current, patch);
				nav.goBack();
			} else {
				const created = await create(kind, { ...base, ...patch });
				nav.replace("Detail", { kind, id: created });
			}
		} catch (error) {
			toast.fail(error);
			setBusy(false);
		}
	}

	return (
		<FormFrame
			busy={busy}
			canSave={title !== "" && (dirty || !current)}
			dirty={dirty}
			onClose={() => nav.goBack()}
			onSave={() => void save()}
			onStep={setStep}
			step={step}
			steps={steps.map((s) => ({ value: s.title, label: s.title }))}
			title={
				current
					? `Editar ${kind === "npc" ? spec.singular : spec.singular.toLowerCase()}`
					: spec.create
			}
		>
			<Fields fields={shown?.fields ?? []} onChange={set} values={values} />
			{staff && kind !== "session" && shown === steps[0] ? (
				<SwitchField
					hint="Jogadores só veem depois que você revelar."
					label="Só mestres veem"
					onChange={(hidden) => {
						set("visibility", hidden ? "master_secret" : "public");
						if (kind === "npc") set("share", hidden ? "staff" : "table");
					}}
					value={secret}
				/>
			) : null}
		</FormFrame>
	);
}

// ── Personagem ───────────────────────────────────────────────────────

type CharacterStep = "who" | "stats" | "combat" | "skills" | "story";

const whoFields: FieldSpec[] = [
	{ key: "characterName", label: "Nome do personagem" },
	{ key: "race", label: "Raça", type: "short" },
	{ key: "class", label: "Classe", type: "short" },
	{ key: "subclass", label: "Subclasse", type: "short" },
	{ key: "background", label: "Antecedente", type: "short" },
	{ key: "alignment", label: "Tendência", type: "short" },
	{ key: "playerName", label: "Jogador", type: "short" },
];
const storyFields: FieldSpec[] = [
	{ key: "notes", label: "Anotações", type: "long" },
	{ key: "personalityTraits", label: "Personalidade", type: "long" },
	{ key: "ideals", label: "Ideais", type: "long" },
	{ key: "bonds", label: "Vínculos", type: "long" },
	{ key: "flaws", label: "Defeitos", type: "long" },
	{ key: "languages", label: "Idiomas" },
	{ key: "proficiencies", label: "Proficiências", type: "long" },
];

export function NewCharacterScreen() {
	const { active } = useCampaign();
	const system = (active?.system ?? "dnd5e") as RpgSystem;
	return (
		<CharacterForm
			base={{
				...characterDefaults,
				system,
				speed: systemSpeedUnit(system) === "ft" ? 30 : 9,
			}}
		/>
	);
}

export function EditCharacterScreen({
	route,
}: {
	route: RouteProp<StackParams, "EditCharacter">;
}) {
	const { entity } = useEntity("character", route.params.id);
	return entity ? <CharacterForm base={entity} current={entity} /> : null;
}

function CharacterForm({
	base,
	current,
}: {
	base: Omit<Character, "id" | "createdAt">;
	current?: Character;
}) {
	const nav = useNav();
	const toast = useToast();
	const { create, update, remove } = useSaveEntity();
	const canDelete = useCanDelete("character", current);
	const { values, patch, dirty, set } = useDraft(base);
	const [step, setStep] = useState<CharacterStep>("who");
	const [busy, setBusy] = useState(false);
	const draft = values as unknown as Character;
	const dnd = isDnd5(draft.system);
	const steps: { value: CharacterStep; label: string }[] = [
		{ value: "who", label: "Quem é" },
		{ value: "stats", label: "Atributos" },
		{ value: "combat", label: "Combate" },
		...(dnd ? [{ value: "skills" as const, label: "Perícias" }] : []),
		{ value: "story", label: "História" },
	];

	function setLevel(level: number) {
		if (level < 1 || level > 99) return;
		// O bônus acompanha o nível, a não ser que alguém tenha escrito outro.
		if (
			dnd &&
			draft.proficiencyBonus === calculateProficiencyBonus(draft.level || 1)
		)
			set("proficiencyBonus", calculateProficiencyBonus(level));
		set("level", level);
	}

	function setScore(key: string, score: number) {
		if (score < 0 || score > 99) return;
		if (
			key === "dexterity" &&
			dnd &&
			(draft.initiative || 0) === calculateAbilityModifier(draft.dexterity)
		)
			set("initiative", calculateAbilityModifier(score));
		if (key in characterDefaults && key !== "appearance") set(key, score);
		else set("systemAttributes", { ...draft.systemAttributes, [key]: score });
	}

	async function save() {
		setBusy(true);
		try {
			if (current) {
				await update("character", current, patch);
				nav.goBack();
			} else {
				const id = await create("character", {
					...base,
					...patch,
					health: draft.healthMax,
				});
				nav.replace("Sheet", { id });
			}
		} catch (error) {
			toast.fail(error);
			setBusy(false);
		}
	}

	function confirmRemove() {
		if (!current) return;
		Alert.alert(
			`Excluir ${current.characterName}?`,
			"A ficha some para toda a mesa e não pode ser recuperada.",
			[
				{ text: "Cancelar", style: "cancel" },
				{
					text: "Excluir ficha",
					style: "destructive",
					onPress: () =>
						void remove("character", current).then(
							() => nav.popToTop(),
							toast.fail,
						),
				},
			],
		);
	}

	return (
		<FormFrame
			busy={busy}
			canSave={draft.characterName.trim() !== "" && (dirty || !current)}
			dirty={dirty}
			onClose={() => nav.goBack()}
			onSave={() => void save()}
			onStep={setStep}
			step={step}
			steps={steps}
			title={current ? "Editar ficha" : "Nova ficha"}
		>
			{step === "who" ? (
				<>
					<Fields fields={whoFields} onChange={set} values={values} />
					<Stepper
						label="Nível"
						onMinus={
							draft.level > 1 ? () => setLevel(draft.level - 1) : undefined
						}
						onPlus={() => setLevel(draft.level + 1)}
						value={String(draft.level)}
					/>
					{current && canDelete ? (
						<Button
							icon="trash-outline"
							label="Excluir ficha"
							onPress={confirmRemove}
							variant="danger"
						/>
					) : null}
				</>
			) : step === "stats" ? (
				<View style={styles.scores}>
					{systemAttributes(draft.system).map(({ key, label }) => {
						const score = characterAttributeScore(draft, key);
						return (
							<View key={key} style={styles.score}>
								<Text maxFontSizeMultiplier={1.2} style={text.label}>
									{label}
									{dnd ? `  ${signed(calculateAbilityModifier(score))}` : ""}
								</Text>
								<View style={styles.scoreLine}>
									<IconButton
										icon="remove"
										label={`Diminuir ${label}`}
										onPress={() => {
											tap();
											setScore(key, score - 1);
										}}
									/>
									<Text maxFontSizeMultiplier={1.2} style={styles.scoreValue}>
										{score}
									</Text>
									<IconButton
										icon="add"
										label={`Aumentar ${label}`}
										onPress={() => {
											tap();
											setScore(key, score + 1);
										}}
									/>
								</View>
							</View>
						);
					})}
				</View>
			) : step === "combat" ? (
				<View style={styles.wrap}>
					{(
						[
							["healthMax", "Vida máxima"],
							["armorClass", "Classe de armadura"],
							["speed", "Deslocamento"],
							["initiative", "Iniciativa"],
							["proficiencyBonus", "Proficiência"],
						] as const
					).map(([key, label]) => (
						<NumberField
							key={key}
							label={label}
							onChange={(next) => set(key, next)}
							value={Number(draft[key]) || 0}
						/>
					))}
					<TextField
						label="Dados de vida"
						onChange={(next) => set("hitDice", next)}
						placeholder="5d8"
						half
						value={draft.hitDice ?? ""}
					/>
					{dnd ? (
						<View style={styles.saves}>
							<Text style={text.label}>Salvaguardas proficientes</Text>
							<View style={styles.saveChips}>
								{systemAttributes(draft.system).map(({ key, label }) => {
									const on = draft.savingThrowProficiencies?.[key] === true;
									return (
										<Touchable
											key={key}
											accessibilityRole="checkbox"
											accessibilityState={{ checked: on }}
											haptic
											onPress={() =>
												set("savingThrowProficiencies", {
													...draft.savingThrowProficiencies,
													[key]: !on,
												})
											}
											style={[styles.saveChip, on && styles.saveChipOn]}
										>
											<Text
												maxFontSizeMultiplier={1.15}
												style={[styles.saveLabel, on && styles.saveLabelOn]}
											>
												{label}
											</Text>
										</Touchable>
									);
								})}
							</View>
						</View>
					) : null}
				</View>
			) : step === "skills" ? (
				<SkillPicker
					onChange={(next) => set("skillProficiencies", next)}
					value={draft.skillProficiencies ?? {}}
				/>
			) : (
				<Fields fields={storyFields} onChange={set} values={values} />
			)}
		</FormFrame>
	);
}

type Levels = NonNullable<Character["skillProficiencies"]>;
const levelName = {
	none: "—",
	half: "Meia",
	proficient: "Prof.",
	expertise: "Esp.",
};
const nextLevel = {
	none: "proficient",
	proficient: "expertise",
	expertise: "half",
	half: "none",
} as const;

function SkillPicker({
	value,
	onChange,
}: {
	value: Levels;
	onChange: (value: Levels) => void;
}) {
	return (
		<>
			<Text style={text.small}>
				Toque para alternar entre proficiente, especialista, meia proficiência e
				nenhuma.
			</Text>
			<View style={styles.skills}>
				{DND5E_SKILLS.map((skill) => {
					const level = value[skill.id] ?? "none";
					const on = level !== "none";
					return (
						<Touchable
							key={skill.id}
							accessibilityLabel={`${skill.name}: ${on ? levelName[level] : "sem proficiência"}`}
							haptic
							onPress={() =>
								onChange({ ...value, [skill.id]: nextLevel[level] })
							}
							style={[styles.skill, on && styles.skillOn]}
						>
							<Text
								maxFontSizeMultiplier={1.1}
								numberOfLines={1}
								style={[styles.skillName, on && styles.skillNameOn]}
							>
								{skill.name}
							</Text>
							{on ? (
								<Text maxFontSizeMultiplier={1.1} style={styles.skillLevel}>
									{levelName[level]}
								</Text>
							) : null}
						</Touchable>
					);
				})}
			</View>
		</>
	);
}

// ── Item da mochila ──────────────────────────────────────────────────

const places = [
	{ value: "backpack", label: "Mochila" },
	{ value: "equipped", label: "Equipado" },
	{ value: "mount_stash", label: "Guardado" },
] as const;

export function InventoryItemScreen({
	route,
}: {
	route: RouteProp<StackParams, "InventoryItem">;
}) {
	const { characterId, entryId } = route.params;
	const nav = useNav();
	const toast = useToast();
	const { entity: character } = useEntity("character", characterId);
	const items = useItemsById();
	const { update } = useSaveEntity();
	const entry = character?.inventoryList?.find((e) => e.id === entryId);
	const [patch, setPatch] = useState<Partial<InventoryItem>>({});
	if (!character)
		return (
			<Empty
				icon="bag-outline"
				title="Ficha indisponível"
				message="Volte e abra a ficha de novo."
			/>
		);

	const value: InventoryItem = {
		id: entryId ?? "",
		name: "",
		quantity: 1,
		weightLbs: 0,
		location: "backpack",
		category: "gear",
		...entry,
		...patch,
	};
	const linked = value.campaignItemId
		? items.get(value.campaignItemId)
		: undefined;
	const term = value.name.trim().toLowerCase();
	const suggestions =
		entry || linked || term.length < 2
			? []
			: [...items.values()]
					.filter((item) => item.name.toLowerCase().includes(term))
					.slice(0, 3);

	function write(list: InventoryItem[]) {
		if (!character) return;
		nav.goBack();
		void update("character", character, { inventoryList: list }, true).catch(
			toast.fail,
		);
	}
	const list = character.inventoryList ?? [];
	function save() {
		const next = { ...value, name: value.name.trim() };
		// O encaixe antigo não vale mais se o item saiu do corpo.
		if (next.location !== "equipped") delete next.slot;
		write(
			entry
				? list.map((e) => (e.id === entry.id ? next : e))
				: [...list, { ...next, id: crypto.randomUUID() }],
		);
	}

	return (
		<View style={styles.sheet}>
			<View style={styles.sheetTop}>
				<Text numberOfLines={1} style={[text.heading, styles.flex]}>
					{entry ? (linked?.name ?? entry.name) : "Adicionar à mochila"}
				</Text>
				{linked ? (
					<Button
						label="Ver item"
						onPress={() => {
							nav.goBack();
							nav.navigate("Detail", { kind: "item", id: linked.id });
						}}
						variant="soft"
					/>
				) : null}
			</View>
			{entry && linked ? null : (
				<TextField
					autoFocus={!entry}
					label="Nome"
					onChange={(name) => setPatch({ ...patch, name })}
					value={value.name}
				/>
			)}
			{suggestions.length > 0 ? (
				<Choices
					label="Da campanha"
					onChange={(id) => {
						const item = items.get(id);
						if (item)
							setPatch({ ...patch, name: item.name, campaignItemId: item.id });
					}}
					options={suggestions.map((item) => ({
						value: item.id,
						label: item.name,
					}))}
					value=""
				/>
			) : null}
			<Stepper
				label="Quantidade"
				onMinus={
					value.quantity > 1
						? () => setPatch({ ...patch, quantity: value.quantity - 1 })
						: undefined
				}
				onPlus={() => setPatch({ ...patch, quantity: value.quantity + 1 })}
				value={String(value.quantity)}
			/>
			<Choices
				label="Onde está"
				onChange={(location) =>
					setPatch({
						...patch,
						location: location as InventoryItem["location"],
					})
				}
				options={places}
				value={value.location}
			/>
			<View style={styles.sheetActions}>
				{entry ? (
					<Button
						label="Remover"
						onPress={() => write(list.filter((e) => e.id !== entry.id))}
						style={styles.flex}
						variant="danger"
					/>
				) : null}
				<Button
					disabled={value.name.trim() === ""}
					label="Salvar"
					onPress={save}
					style={styles.flex}
				/>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	wrap: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
	scores: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
	score: {
		flexBasis: "45%",
		flexGrow: 1,
		alignItems: "center",
		paddingTop: 12,
		paddingBottom: 4,
		borderRadius: radius.lg,
		backgroundColor: color.card,
	},
	scoreLine: {
		width: "100%",
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingHorizontal: 6,
	},
	scoreValue: { ...text.number, fontSize: 24 },
	saves: { width: "100%", gap: 8, marginTop: 4 },
	saveChips: { flexDirection: "row", gap: 6 },
	saveChip: {
		flex: 1,
		minHeight: 44,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: radius.md,
		backgroundColor: color.elevated,
	},
	saveChipOn: { backgroundColor: color.primaryStrong },
	saveLabel: {
		color: color.mutedForeground,
		fontFamily: font.semibold,
		fontSize: 13,
	},
	saveLabelOn: { color: color.onPrimary },
	skills: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	skill: {
		flexBasis: "45%",
		flexGrow: 1,
		minHeight: 46,
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		paddingHorizontal: 12,
		borderRadius: radius.md,
		backgroundColor: color.card,
	},
	skillOn: { backgroundColor: color.primaryMuted },
	skillName: {
		flex: 1,
		color: color.mutedForeground,
		fontFamily: font.medium,
		fontSize: 13.5,
	},
	skillNameOn: { color: color.foreground },
	skillLevel: {
		color: color.primary,
		fontFamily: font.semibold,
		fontSize: 12,
	},
	sheet: { gap: 14, padding: gutter, paddingTop: 22, paddingBottom: 28 },
	sheetTop: { flexDirection: "row", alignItems: "center", gap: 10 },
	sheetActions: { flexDirection: "row", gap: 10 },
});
