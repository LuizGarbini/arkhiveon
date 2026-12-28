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
import { SHARE_OPTIONS } from "@/lib/content-audience";
import { normalizeOrdemWeapon, ORDEM_WEAPON_MODES } from "@/lib/ordem/attacks";
import { ordemItemSpaces } from "@/lib/ordem/carry";
import {
	ORDEM_CATEGORY_LABELS,
	ordemItemCategory,
	patenteForPrestige,
} from "@/lib/ordem/patente";
import { createDefaultSheetLayout } from "@/lib/sheet-modules";
import type {
	Character,
	InventoryItem,
	OrdemWeaponMode,
	OrdemWeaponStats,
	RpgSystem,
} from "@/lib/store/types";
import { systemAttributes, systemSpeedUnit } from "@/lib/system-attributes";
import { systemFields } from "@/lib/system-fields";
import { tryParseDiceFormula } from "@/lib/vtt/dice";
import { useCampaign } from "../campaign";
import { isDnd5, signed } from "../character";
import {
	useCanDelete,
	useEntities,
	useEntity,
	useItemsById,
	useMembers,
	useSaveEntity,
} from "../data";
import { type FieldSpec, kinds, read } from "../entities";
import {
	Choices,
	Fields,
	FormFrame,
	ImageField,
	NumberField,
	SwitchField,
	TextField,
	type Values,
} from "../fields";
import { type StackParams, useNav } from "../navigation";
import {
	nexOf,
	ordemClasses,
	ordemFollow,
	ordemOrigins,
	ordemPaths,
	ordemRanks,
	ordemStart,
} from "../ordem";
import { classArt } from "../portraits";
import { color, font, gutter, radius, text } from "../theme";
import { ink, toneOf } from "../tones";
import {
	Button,
	Empty,
	IconButton,
	Segments,
	Stepper,
	Touchable,
	tap,
	useToast,
} from "../ui";
import { formArt } from "../world-art";

/** Guarda só o que a pessoa mudou, para não sobrescrever o resto da mesa. */
function useDraft(
	base: object,
	/** Campos que acompanham a mudança de outro. */
	follow?: (before: Values, after: Values) => object,
) {
	const [patch, setPatch] = useState<Values>({});
	return {
		values: { ...base, ...patch } as Values,
		patch,
		dirty: Object.keys(patch).length > 0,
		set: (key: string, value: unknown) =>
			setPatch((current) => {
				const next = { ...current, [key]: value };
				return {
					...next,
					...follow?.({ ...base, ...current }, { ...base, ...next }),
				};
			}),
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
			art={formArt(kind, values)}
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
			{shown === steps[0] && "imageUrl" in spec.defaults ? (
				<ImageField
					icon={spec.icon}
					name={title}
					onChange={({ imageUrl }) => set("imageUrl", imageUrl)}
					uri={read(values, "imageUrl")}
				/>
			) : null}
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
	{ key: "xp", label: "XP", type: "number" },
];
const storyFields: FieldSpec[] = [
	{ key: "notes", label: "Anotações", type: "long" },
	{ key: "personalityTraits", label: "Personalidade", type: "long" },
	{ key: "ideals", label: "Ideais", type: "long" },
	{ key: "bonds", label: "Vínculos", type: "long" },
	{ key: "flaws", label: "Defeitos", type: "long" },
	{ key: "languages", label: "Idiomas" },
	{ key: "proficiencies", label: "Proficiências", type: "long" },
	{ key: "appearance", label: "Aparência", type: "long" },
	{ key: "age", label: "Idade", type: "short" },
	{ key: "height", label: "Altura", type: "short" },
	{ key: "weight", label: "Peso", type: "short" },
	{ key: "eyes", label: "Olhos", type: "short" },
	{ key: "hair", label: "Cabelo", type: "short" },
	{ key: "skin", label: "Pele", type: "short" },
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
				...(system === "ordem" ? ordemStart : {}),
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

/** Quem é o agente, com os nomes de Ordem Paranormal. */
function AgentFields({
	draft,
	onChange,
	onOwn,
}: {
	draft: Character;
	onChange: (key: string, value: unknown) => void;
	onOwn: (key: string, value: string) => void;
}) {
	const nex = nexOf(draft);
	const setNex = (next: number) => {
		onOwn("nex", String(next));
		onChange("level", Math.max(1, Math.floor(next / 5)));
	};
	const prestige = Number(draft.systemFields?.prestigio) || 0;
	/** A patente acompanha os pontos, a não ser que alguém tenha escolhido outra. */
	const setPrestige = (next: number) => {
		const points = Math.max(0, Math.trunc(next));
		const rank = draft.systemFields?.patente ?? "recruta";
		onChange("systemFields", {
			...draft.systemFields,
			prestigio: String(points),
			patente:
				rank === patenteForPrestige(prestige).value
					? patenteForPrestige(points).value
					: rank,
		});
	};
	const paths = ordemPaths[draft.class];
	return (
		<>
			<TextField
				label="Nome do agente"
				onChange={(value) => onChange("characterName", value)}
				value={draft.characterName}
			/>
			<Stepper
				label="NEX"
				onMinus={nex > 5 ? () => setNex(nex - 5) : undefined}
				onPlus={nex < 100 ? () => setNex(nex + 5) : undefined}
				value={`${nex}%`}
			/>
			<Choices
				label="Classe"
				onChange={(value) => {
					onChange("class", value);
					// A trilha pertence à classe.
					if (value !== draft.class) onChange("subclass", "");
				}}
				options={ordemClasses}
				value={draft.class}
			/>
			{paths ? (
				<Choices
					key={draft.class}
					label="Trilha"
					onChange={(value) => onChange("subclass", value)}
					options={paths}
					value={draft.subclass}
				/>
			) : null}
			<Choices
				first={5}
				label="Origem"
				onChange={(value) => onChange("race", value)}
				options={ordemOrigins}
				value={draft.race}
			/>
			<NumberField
				label="Pontos de Prestígio"
				onChange={setPrestige}
				value={prestige}
			/>
			<Choices
				label="Patente"
				onChange={(value) => onOwn("patente", value)}
				options={ordemRanks}
				value={String(draft.systemFields?.patente ?? "recruta")}
			/>
			<Fields
				fields={agentFields}
				onChange={onChange}
				values={draft as unknown as Values}
			/>
		</>
	);
}

const agentFields: FieldSpec[] = [{ key: "playerName", label: "Jogador" }];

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
	const { values, patch, dirty, set } = useDraft(base, (before, after) =>
		base.system === "ordem"
			? ordemFollow(
					before as unknown as Character,
					after as unknown as Character,
				)
			: {},
	);
	const [step, setStep] = useState<CharacterStep>("who");
	const [busy, setBusy] = useState(false);
	const draft = values as unknown as Character;
	const dnd = isDnd5(draft.system);
	const ordem = draft.system === "ordem";
	const members = useMembers();
	const own = draft.systemFields ?? {};
	/** Campos do sistema: os de identidade na primeira etapa, o resto no combate. */
	const ownSpecs = (identity: boolean): FieldSpec[] =>
		systemFields(draft.system)
			.filter((field) => (field.section === "identity") === identity)
			.map(({ key, label, type }) => ({
				key,
				label,
				type: type === "textarea" ? "long" : type === "number" ? type : "line",
			}));
	const hasSanity =
		draft.sanityMax > 0 ||
		createDefaultSheetLayout(draft.system).modules.some(
			(module) => module.kind === "sanity",
		);
	const setOwn = (key: string, value: string) =>
		set("systemFields", { ...own, [key]: value });
	const unit = draft.speedUnit ?? systemSpeedUnit(draft.system);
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
					// Começa com tudo cheio.
					health: draft.healthMax,
					sanity: draft.sanityMax,
					...(own.peMax && !Number(own.pe)
						? { systemFields: { ...own, pe: own.peMax } }
						: {}),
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
			art={classArt(draft.class, draft.imageUrl)}
			tint={ink(toneOf(draft))}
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
					{ordem && !current ? (
						<Button
							icon="document-attach-outline"
							label="Já tenho no C.R.I.S.: importar"
							onPress={() => nav.navigate("ImportCris")}
							variant="ghost"
						/>
					) : null}
					<ImageField
						fallback={classArt(draft.class, draft.imageUrl)}
						name={draft.characterName}
						onChange={({ imageUrl, imageAssetId }) => {
							set("imageUrl", imageUrl);
							set("imageAssetId", imageAssetId);
						}}
						uri={draft.imageUrl}
					/>
					{draft.system === "ordem" ? (
						<AgentFields draft={draft} onChange={set} onOwn={setOwn} />
					) : (
						<>
							<Fields fields={whoFields} onChange={set} values={values} />
							<Fields
								fields={ownSpecs(true)}
								onChange={(key, value) => setOwn(key, String(value))}
								values={own}
							/>
						</>
					)}
					<Choices
						label="Quem vê esta ficha"
						onChange={(share) => set("share", share)}
						options={SHARE_OPTIONS}
						value={draft.share ?? "table"}
					/>
					{draft.share === "chosen" ? (
						<View>
							{members.data
								?.filter((member) => member.role !== "owner")
								.map((member) => {
									const shared = draft.sharedWith ?? [];
									const on = shared.includes(member.user_id);
									return (
										<SwitchField
											key={member.user_id}
											label={
												member.display_name || member.email || "Participante"
											}
											onChange={(next) =>
												set(
													"sharedWith",
													next
														? [...shared, member.user_id]
														: shared.filter((id) => id !== member.user_id),
												)
											}
											value={on}
										/>
									);
								})}
						</View>
					) : null}
					{draft.system === "ordem" ? null : (
						<Stepper
							label="Nível"
							onMinus={
								draft.level > 1 ? () => setLevel(draft.level - 1) : undefined
							}
							onPlus={() => setLevel(draft.level + 1)}
							value={String(draft.level)}
						/>
					)}
					{current ? (
						<Button
							icon="copy-outline"
							label="Copiar para outra campanha"
							onPress={() => nav.navigate("CopyCharacter", { id: current.id })}
							variant="ghost"
						/>
					) : null}
					{current && canDelete ? (
						<Button
							icon="trash-outline"
							label="Excluir ficha"
							onPress={confirmRemove}
							variant="quietDanger"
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
							["armorClass", ordem ? "Defesa" : "Classe de armadura"],
							["speed", "Deslocamento"],
							["initiative", "Iniciativa"],
							...(ordem
								? []
								: ([["proficiencyBonus", "Proficiência"]] as const)),
							["visionDistance", `Visão (${unit})`],
							["darkvisionDistance", `Visão no escuro (${unit})`],
							...(hasSanity
								? ([["sanityMax", "Sanidade máxima"]] as const)
								: []),
						] as const
					).map(([key, label]) => (
						<NumberField
							key={key}
							label={label}
							// Sem visão anotada, a mesa usa o alcance do token.
							onChange={(next) =>
								set(key, next || !/vision/i.test(key) ? next : undefined)
							}
							value={Number(draft[key]) || 0}
						/>
					))}
					{ordem ? null : (
						<TextField
							label="Dados de vida"
							onChange={(next) => set("hitDice", next)}
							placeholder="5d8"
							half
							value={draft.hitDice ?? ""}
						/>
					)}
					<Fields
						fields={ownSpecs(false)}
						onChange={(key, value) => setOwn(key, String(value))}
						values={own}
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

const kindsOfItem = [
	{ value: "gear", label: "Equipamento" },
	{ value: "weapon", label: "Arma" },
	{ value: "armor", label: "Proteção" },
];

/** O que a arma precisa para virar ataque na ficha de Ordem Paranormal. */
function WeaponFields({
	weapon,
	onChange,
}: {
	weapon: OrdemWeaponStats;
	onChange: (next: Partial<OrdemWeaponStats>) => void;
}) {
	return (
		<>
			<View style={styles.wrap}>
				<TextField
					half
					label="Dano, sem o atributo"
					onChange={(damage) => onChange({ damage })}
					placeholder="1d8"
					value={weapon.damage}
				/>
				<NumberField
					label="Bônus no ataque"
					onChange={(attackBonus) => onChange({ attackBonus })}
					value={weapon.attackBonus ?? 0}
				/>
				<NumberField
					label="Crítico a partir de"
					onChange={(critRange) => onChange({ critRange })}
					value={weapon.critRange ?? 20}
				/>
				<NumberField
					label="Crítico multiplica por"
					onChange={(critMultiplier) => onChange({ critMultiplier })}
					value={weapon.critMultiplier ?? 2}
				/>
			</View>
			<Choices
				label="Como ataca"
				onChange={(mode) => onChange({ mode: mode as OrdemWeaponMode })}
				options={Object.entries(ORDEM_WEAPON_MODES).map(
					([value, { label }]) => ({ value, label }),
				)}
				value={weapon.mode}
			/>
		</>
	);
}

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
	const [page, setPage] = useState<"item" | "attack">("item");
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
	const ordem = character.system === "ordem";
	const armed = ordem && value.category === "weapon";
	const weapon: OrdemWeaponStats = value.ordemWeapon ?? {
		damage: "",
		mode: "melee",
	};
	const setWeapon = (next: Partial<OrdemWeaponStats>) =>
		setPatch({ ...patch, ordemWeapon: { ...weapon, ...next } });
	const badDamage =
		armed && weapon.damage.trim() !== "" && !tryParseDiceFormula(weapon.damage);
	const linked = value.campaignItemId
		? items.get(value.campaignItemId)
		: undefined;
	const spaces = ordemItemSpaces(value);
	const setSpaces = (next: number) =>
		setPatch({ ...patch, spaces: Math.max(0, next) });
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
		if (armed && weapon.damage.trim())
			next.ordemWeapon = normalizeOrdemWeapon(weapon);
		else delete next.ordemWeapon;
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
			{armed ? (
				<Segments
					onChange={setPage}
					options={[
						{ value: "item", label: "Item" },
						{ value: "attack", label: "Ataque" },
					]}
					value={page}
				/>
			) : null}
			{armed && page === "attack" ? (
				<WeaponFields onChange={setWeapon} weapon={weapon} />
			) : (
				<>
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
									setPatch({
										...patch,
										name: item.name,
										campaignItemId: item.id,
									});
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
					{ordem ? (
						<>
							<Choices
								label="Tipo"
								onChange={(category) =>
									setPatch({
										...patch,
										category: category as InventoryItem["category"],
									})
								}
								options={kindsOfItem}
								value={
									kindsOfItem.find((kind) => kind.value === value.category)
										?.value ?? "gear"
								}
							/>
							<Choices
								label="Categoria"
								onChange={(next) =>
									setPatch({ ...patch, ordemCategory: Number(next) })
								}
								options={ORDEM_CATEGORY_LABELS.map((label, index) => ({
									value: String(index),
									label,
								}))}
								value={String(ordemItemCategory(value))}
							/>
							<Stepper
								label="Espaços"
								onMinus={spaces > 0 ? () => setSpaces(spaces - 1) : undefined}
								onPlus={() => setSpaces(spaces + 1)}
								value={String(spaces)}
							/>
						</>
					) : null}
				</>
			)}
			{badDamage ? (
				<Text style={[text.small, styles.wrong]}>
					O dano precisa ser como 1d8 ou 2d6+2.
				</Text>
			) : null}
			<View style={styles.sheetActions}>
				{entry ? (
					<Button
						label="Remover"
						onPress={() => write(list.filter((e) => e.id !== entry.id))}
						style={styles.flex}
						variant="quietDanger"
					/>
				) : null}
				<Button
					disabled={value.name.trim() === "" || badDamage}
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
	wrong: { color: color.destructive },
});
