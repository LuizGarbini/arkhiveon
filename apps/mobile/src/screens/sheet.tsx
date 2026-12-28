import Ionicons from "@expo/vector-icons/Ionicons";
import type { RouteProp } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { type ReactNode, useMemo, useRef, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import PagerView from "react-native-pager-view";
import Animated, {
	interpolate,
	useAnimatedStyle,
	useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
	defaultSlotFor,
	EQUIP_SLOT_LABELS,
	equipEntryInSlot,
	formatSpeed,
	hasSpellSlots,
	hitDiceTotal,
	longRestHitDiceUsed,
	longRestSlots,
	pickSlotFor,
	restoreSlot,
	shortRestSlots,
	speedUnitOf,
	spellSlotsOf,
	spendSlot,
	unequipEntry,
} from "@/core/rules";
import { formatSpaces, ordemItemSpaces } from "@/lib/ordem/carry";
import {
	ORDEM_CATEGORY_LABELS,
	ordemItemCategory,
	ordemPatenteInfo,
} from "@/lib/ordem/patente";
import { ordemResourcePatch, ordemResources } from "@/lib/ordem/resources";
import { ordemInitiativeText } from "@/lib/ordem/skills";
import { createDefaultSheetLayout } from "@/lib/sheet-modules";
import type { Character, InventoryItem, Item } from "@/lib/store/types";
import { systemSpeedUnit } from "@/lib/system-attributes";
import { systemFields } from "@/lib/system-fields";
import {
	mergeTableResources,
	normalizeTableResources,
	setInspiration,
} from "@/lib/table-resources";
import {
	healthMax,
	type SheetNumbers,
	sheetNumbers,
	signed,
} from "../character";
import {
	useCanEdit,
	useEntities,
	useEntity,
	useItemsById,
	useSaveEntity,
} from "../data";
import { useDice } from "../dice";
import { read } from "../entities";
import { Icon } from "../icon";
import { type StackParams, useNav } from "../navigation";
import { CharacterAvatar } from "../portraits";
import { color, font, gutter, radius, text } from "../theme";
import { ink, toneOf } from "../tones";
import {
	Button,
	Card,
	Empty,
	Failure,
	HpBar,
	hpTint,
	IconButton,
	Loading,
	Section,
	Stepper,
	Touchable,
	tap,
	useToast,
} from "../ui";
import { fade, schoolLook } from "../world-art";
import { spellLine } from "./compendium";
import { relationNames } from "./quick";
import {
	AbilityShield,
	AbilityWheel,
	AttackCard,
	fitsWheel,
	PageFrame,
	SheetHero,
	SheetPage,
} from "./sheet-hero";
import {
	OrdemAttacks,
	OrdemCarry,
	OrdemCrises,
	OrdemPools,
	OrdemRitualNumbers,
	OrdemSkills,
	ritualCost,
} from "./sheet-ordem";

interface PageProps {
	character: Character;
	numbers: SheetNumbers;
	items: ReadonlyMap<string, Item>;
	canEdit: boolean;
	save: (patch: Partial<Character>) => void;
	roll: (label: string, modifier: number, damage?: string) => void;
	/** Teste de Ordem Paranormal: o atributo é a quantidade de dados. */
	rollPool: (label: string, pool: number) => void;
}

export function SheetScreen({
	route,
}: {
	route: RouteProp<StackParams, "Sheet">;
}) {
	const nav = useNav();
	const toast = useToast();
	const dice = useDice();
	const { update } = useSaveEntity();
	const query = useEntity("character", route.params.id);
	const items = useItemsById();
	const character = query.entity;
	const canEdit = useCanEdit("character", character);
	const numbers = useMemo(
		() => (character ? sheetNumbers(character, items) : null),
		[character, items],
	);

	if (!character || !numbers)
		return (
			<View style={styles.screen}>
				<HeaderBar onBack={() => nav.goBack()} />
				{query.isPending ? (
					<Loading />
				) : query.isError ? (
					<Failure error={query.error} onRetry={() => void query.refetch()} />
				) : (
					<Empty
						icon="document-outline"
						title="Ficha indisponível"
						message="Ela foi removida ou não está compartilhada com você."
					/>
				)}
			</View>
		);

	const props: PageProps = {
		character,
		numbers,
		items,
		canEdit,
		save: (patch) =>
			void update(
				"character",
				character,
				patch as Record<string, unknown>,
				true,
			).catch(toast.fail),
		roll: (label, modifier, damage) => dice({ label, modifier, damage }),
		rollPool: (label, pool) => dice({ label, modifier: 0, pool }),
	};

	const pages: { key: string; label: string; body: ReactNode }[] = [
		{ key: "summary", label: "Resumo", body: <Summary {...props} /> },
		{ key: "combat", label: "Combate", body: <Combat {...props} /> },
		...(numbers.skills.length > 0 || character.system === "ordem"
			? [{ key: "skills", label: "Perícias", body: <Skills {...props} /> }]
			: []),
		...(usesMagic(character)
			? [
					{
						key: "magic",
						label: character.system === "ordem" ? "Rituais" : "Magias",
						body: <Magic {...props} />,
					},
				]
			: []),
		{ key: "bag", label: "Mochila", body: <Bag {...props} /> },
		{ key: "story", label: "História", body: <Story {...props} /> },
	];

	return (
		<View style={styles.screen}>
			<Pages canEdit={canEdit} character={character} pages={pages}>
				<Vitals canEdit={canEdit} character={character} numbers={numbers} />
			</Pages>
		</View>
	);
}

/** Sistemas sem magia só ganham a aba se a ficha já tiver alguma. */
const usesMagic = (character: Character) =>
	Boolean(character.spellsList?.length || character.spells?.trim()) ||
	createDefaultSheetLayout(character.system).modules.some(
		(module) => module.kind === "magic" && module.enabled,
	);

function HeaderBar({
	onBack,
	children,
}: {
	onBack: () => void;
	children?: ReactNode;
}) {
	const insets = useSafeAreaInsets();
	return (
		<View style={[styles.bar, { paddingTop: insets.top + 4 }]}>
			<IconButton icon="chevron-back" label="Voltar" onPress={onBack} />
			{children}
		</View>
	);
}

/** D&D e parentes. Os outros não têm proficiência nem dados de vida. */
const usesD20 = (numbers: SheetNumbers) =>
	numbers.abilities.some((ability) => ability.modifier !== null);

/** Fica sempre à vista: quanto de vida tem e os números do combate. */
function Vitals({
	character,
	numbers,
	canEdit,
}: {
	character: Character;
	numbers: SheetNumbers;
	canEdit: boolean;
}) {
	const nav = useNav();
	const { stats, proficiency } = numbers;
	const max = healthMax(character);
	const temp = character.tempHealth || 0;
	const unit = speedUnitOf(character, systemSpeedUnit(character.system));
	const d20 = usesD20(numbers);
	return (
		<View style={styles.vitals}>
			<Touchable
				accessibilityLabel={`Pontos de vida: ${character.health} de ${max}${temp ? `, mais ${temp} temporários` : ""}`}
				accessibilityHint={canEdit ? "Abre o ajuste de vida" : undefined}
				disabled={!canEdit}
				haptic
				onPress={() => nav.navigate("Hp", { id: character.id })}
				solid
				style={styles.hp}
			>
				<View style={styles.hpLine}>
					<Text
						maxFontSizeMultiplier={1.15}
						style={[styles.hpValue, { color: hpTint(character.health, max) }]}
					>
						{character.health}
					</Text>
					<Text maxFontSizeMultiplier={1.15} style={text.label}>
						/{max}
					</Text>
					{temp > 0 ? <Text style={styles.temp}>+{temp}</Text> : null}
				</View>
				<HpBar current={character.health} max={max} />
			</Touchable>
			<Vital label={d20 ? "CA" : "Defesa"} value={String(stats.ac.total)} />
			<Vital
				wide={character.system === "ordem"}
				label="Inic."
				value={ordemInitiativeText(character) ?? signed(stats.initiative.total)}
			/>
			<Vital label="Desl." value={formatSpeed(stats.speed.total, unit)} />
			{d20 ? <Vital label="Prof." value={signed(proficiency)} /> : null}
		</View>
	);
}

function Vital({
	label,
	value,
	wide = false,
}: {
	label: string;
	value: string;
	wide?: boolean;
}) {
	return (
		<View
			accessible
			accessibilityLabel={`${label} ${value}`}
			style={[styles.vital, wide && styles.vitalWide]}
		>
			<Text
				adjustsFontSizeToFit
				maxFontSizeMultiplier={1.15}
				numberOfLines={1}
				style={styles.vitalValue}
			>
				{value}
			</Text>
			<Text
				maxFontSizeMultiplier={1.1}
				numberOfLines={1}
				style={styles.vitalLabel}
			>
				{label}
			</Text>
		</View>
	);
}

function Pages({
	pages,
	character,
	canEdit,
	children,
}: {
	pages: { key: string; label: string; body: ReactNode }[];
	character: Character;
	canEdit: boolean;
	/** Vida e números, acima das abas. */
	children: ReactNode;
}) {
	const active = useSharedValue(0);
	const y = useSharedValue(0);
	const tint = ink(toneOf(character));
	const pager = useRef<PagerView>(null);
	const strip = useRef<ScrollView>(null);
	const [frames, setFrames] = useState<
		Record<number, { x: number; w: number }>
	>({});
	const [index, setIndex] = useState(0);
	const progress = useSharedValue(0);
	const spots = pages.map((_, i) => frames[i] ?? { x: 0, w: 0 });
	const stops = pages.map((_, i) => i);
	const starts = spots.map((spot) => spot.x + 12);
	const widths = spots.map((spot) => Math.max(0, spot.w - 24));
	// A linha acompanha o dedo durante o arrasto, não só no fim.
	const line = useAnimatedStyle(() => ({
		width: interpolate(progress.value, stops, widths),
		transform: [{ translateX: interpolate(progress.value, stops, starts) }],
	}));

	function settle(next: number) {
		setIndex(next);
		active.value = next;
		strip.current?.scrollTo({
			x: Math.max(0, (frames[next]?.x ?? 0) - 90),
		});
	}

	return (
		<>
			<PagerView
				ref={pager}
				onPageScroll={({ nativeEvent }) => {
					progress.value = nativeEvent.position + nativeEvent.offset;
				}}
				onPageSelected={({ nativeEvent }) => settle(nativeEvent.position)}
				style={styles.flex}
			>
				{pages.map((page, i) => (
					<View key={page.key} collapsable={false} style={styles.flex}>
						<PageFrame active={active} index={i} y={y}>
							{page.body}
						</PageFrame>
					</View>
				))}
			</PagerView>
			<SheetHero
				canEdit={canEdit}
				character={character}
				maxHealth={healthMax(character)}
				y={y}
			>
				{children}
				<ScrollView
					ref={strip}
					accessibilityRole="tablist"
					contentContainerStyle={styles.tabs}
					horizontal
					showsHorizontalScrollIndicator={false}
					style={styles.tabStrip}
				>
					{pages.map((page, i) => (
						<View
							key={page.key}
							onLayout={({ nativeEvent }) => {
								const { x, width: w } = nativeEvent.layout;
								setFrames((current) => ({ ...current, [i]: { x, w } }));
							}}
						>
							<Touchable
								accessibilityRole="tab"
								accessibilityState={{ selected: i === index }}
								haptic
								onPress={() => {
									pager.current?.setPage(i);
									settle(i);
								}}
								style={styles.tab}
							>
								<Text
									maxFontSizeMultiplier={1.2}
									style={[styles.tabLabel, i === index && styles.tabLabelOn]}
								>
									{page.label}
								</Text>
							</Touchable>
						</View>
					))}
					<Animated.View
						pointerEvents="none"
						style={[styles.tabLine, { backgroundColor: tint }, line]}
					/>
				</ScrollView>
			</SheetHero>
		</>
	);
}

// ── Resumo ───────────────────────────────────────────────────────────

function Summary({
	character,
	numbers,
	canEdit,
	save,
	roll,
	rollPool,
}: PageProps) {
	const ordem = character.system === "ordem";
	const d20 = usesD20(numbers);
	const counters = countersOf(character);
	/** Sistema sem teste de d20 para o atributo: só mostra o valor. */
	const fixed = (ability: { modifier: number | null }) =>
		ability.modifier === null && !ordem;
	const resources = normalizeTableResources(character.tableResources);
	const hitDice = hitDiceTotal(character.hitDice);
	const hitDiceUsed = Math.min(character.hitDiceUsed ?? 0, hitDice);
	const hasResources =
		d20 ||
		ordem ||
		resources.inspiration > 0 ||
		counters.sanity ||
		counters.numbers.length > 0;
	const slots = spellSlotsOf(character);
	const deaths = character.deathSaves ?? { successes: 0, failures: 0 };

	const setInsp = (value: number) =>
		save({
			tableResources: mergeTableResources(
				character.tableResources,
				setInspiration(resources, value),
			),
		});

	function rest(long: boolean) {
		const patch: Partial<Character> = long
			? {
					health: healthMax(character),
					tempHealth: 0,
					deathSaves: { successes: 0, failures: 0 },
					...(hitDice > 0
						? { hitDiceUsed: longRestHitDiceUsed(hitDiceUsed, hitDice) }
						: {}),
				}
			: {};
		if (hasSpellSlots(slots))
			patch.spellSlotsState = long
				? longRestSlots(slots)
				: shortRestSlots(slots);
		Alert.alert(
			long ? "Fazer descanso longo?" : "Fazer descanso curto?",
			long
				? "Recupera toda a vida, os espaços de magia e metade dos dados de vida."
				: "Recupera os espaços de Pacto. Para curar, gaste dados de vida.",
			[
				{ text: "Cancelar", style: "cancel" },
				{
					text: "Descansar",
					onPress: () => {
						if (Object.keys(patch).length > 0) save(patch);
					},
				},
			],
		);
	}

	return (
		<SheetPage>
			{ordem && fitsWheel(numbers.abilities) ? (
				<AbilityWheel
					abilities={numbers.abilities}
					character={character}
					onRoll={(ability) =>
						rollPool(ability.label, Number(ability.score) || 0)
					}
				/>
			) : (
				<View style={styles.abilities}>
					{numbers.abilities.map((ability) => (
						<View key={ability.key} style={styles.ability}>
							<Touchable
								accessibilityLabel={`${ability.label} ${ability.score}${ability.modifier === null ? "" : `, modificador ${signed(ability.modifier)}`}${fixed(ability) ? "" : ". Rolar teste"}`}
								disabled={fixed(ability)}
								onPress={() =>
									ordem
										? rollPool(ability.label, Number(ability.score) || 0)
										: roll(ability.label, ability.modifier ?? 0)
								}
								solid
								style={styles.abilityMain}
							>
								<AbilityShield ability={ability} character={character} />
							</Touchable>
							{ability.save === null ? null : (
								<Touchable
									accessibilityLabel={`Salvaguarda de ${ability.label} ${signed(ability.save)}${ability.proficient ? ", proficiente" : ""}. Rolar`}
									onPress={() =>
										roll(`Salvaguarda ${ability.label}`, ability.save ?? 0)
									}
									style={styles.save}
								>
									<Ionicons
										name={ability.proficient ? "shield" : "shield-outline"}
										size={13}
										color={
											ability.proficient
												? ink(toneOf(character))
												: color.mutedForeground
										}
									/>
									<Text maxFontSizeMultiplier={1.1} style={text.label}>
										Salv.
									</Text>
									<Text maxFontSizeMultiplier={1.15} style={styles.saveText}>
										{signed(ability.save)}
									</Text>
								</Touchable>
							)}
						</View>
					))}
				</View>
			)}

			{character.health <= 0 && numbers.skills.length > 0 ? (
				<Card style={styles.deaths}>
					<Text style={text.heading}>Salvaguardas contra a morte</Text>
					<Marks
						count={deaths.successes}
						disabled={!canEdit}
						label="Sucessos"
						onChange={(successes) =>
							save({ deathSaves: { ...deaths, successes } })
						}
						tint={color.success}
						total={3}
					/>
					<Marks
						count={deaths.failures}
						disabled={!canEdit}
						label="Falhas"
						onChange={(failures) =>
							save({ deathSaves: { ...deaths, failures } })
						}
						tint={color.destructive}
						total={3}
					/>
				</Card>
			) : null}

			{ordem ? (
				<OrdemCrises canEdit={canEdit} character={character} save={save} />
			) : null}

			{hasResources ? (
				<Card style={styles.resources}>
					{d20 || (!ordem && resources.inspiration > 0) ? (
						<Stepper
							disabled={!canEdit}
							label="Inspiração"
							onMinus={
								resources.inspiration > 0
									? () => setInsp(resources.inspiration - 1)
									: undefined
							}
							onPlus={() => setInsp(resources.inspiration + 1)}
							value={String(resources.inspiration)}
						/>
					) : null}
					{d20 && hitDice > 0 ? (
						<Stepper
							disabled={!canEdit}
							label={`Dados de vida (${character.hitDice})`}
							onMinus={
								hitDiceUsed < hitDice
									? () => save({ hitDiceUsed: hitDiceUsed + 1 })
									: undefined
							}
							onPlus={
								hitDiceUsed > 0
									? () => save({ hitDiceUsed: hitDiceUsed - 1 })
									: undefined
							}
							value={String(hitDice - hitDiceUsed)}
						/>
					) : null}
					{ordem ? (
						<OrdemPools canEdit={canEdit} character={character} save={save} />
					) : (
						<SystemResources
							canEdit={canEdit}
							character={character}
							save={save}
						/>
					)}
				</Card>
			) : null}

			{canEdit && numbers.skills.length > 0 ? (
				<View style={styles.pair}>
					<Button
						icon="cafe-outline"
						label="Descanso curto"
						onPress={() => rest(false)}
						style={styles.rest}
						variant="ghost"
					/>
					<Button
						icon="moon-outline"
						label="Descanso longo"
						onPress={() => rest(true)}
						style={styles.rest}
						variant="ghost"
					/>
				</View>
			) : null}
		</SheetPage>
	);
}

const countersOf = (character: Character) => ({
	numbers: systemFields(character.system).filter(
		(field) => field.type === "number" && !field.key.endsWith("Max"),
	),
	sanity:
		(character.sanityMax ?? 0) > 0 ||
		createDefaultSheetLayout(character.system).modules.some(
			(module) => module.kind === "sanity",
		),
});

/** Os contadores próprios do sistema: sanidade, sorte, fome… */
function SystemResources({
	character,
	canEdit,
	save,
}: Pick<PageProps, "character" | "canEdit" | "save">) {
	const own = character.systemFields ?? {};
	const { numbers, sanity } = countersOf(character);
	const bounds = (value: number, max: number) => ({
		canLess: value > 0,
		canMore: max <= 0 || value < max,
	});
	const mind = character.sanity || 0;
	const mindMax = character.sanityMax || 0;
	const mindBounds = bounds(mind, mindMax);
	return (
		<>
			{sanity ? (
				<Stepper
					disabled={!canEdit}
					label="Sanidade"
					onMinus={
						mindBounds.canLess ? () => save({ sanity: mind - 1 }) : undefined
					}
					onPlus={
						mindBounds.canMore ? () => save({ sanity: mind + 1 }) : undefined
					}
					value={mindMax > 0 ? `${mind}/${mindMax}` : String(mind)}
				/>
			) : null}
			{numbers.map((field) => {
				const value = Number(own[field.key]) || 0;
				const max = Number(own[`${field.key}Max`]) || 0;
				const { canLess, canMore } = bounds(value, max);
				const set = (next: number) =>
					save({ systemFields: { ...own, [field.key]: String(next) } });
				return (
					<Stepper
						key={field.key}
						disabled={!canEdit}
						label={field.label.replace(/ Atual$/, "")}
						onMinus={canLess ? () => set(value - 1) : undefined}
						onPlus={canMore ? () => set(value + 1) : undefined}
						value={max > 0 ? `${value}/${max}` : String(value)}
					/>
				);
			})}
		</>
	);
}

/** Bolinhas: tocar numa marca até ali; tocar na última marcada desfaz. */
function Marks({
	label,
	count,
	total,
	tint,
	disabled,
	onChange,
}: {
	label: string;
	count: number;
	total: number;
	tint: string;
	disabled: boolean;
	onChange: (count: number) => void;
}) {
	return (
		<View style={styles.marks}>
			<Text style={[text.body, styles.flex]}>{label}</Text>
			{Array.from({ length: total }, (_, i) => i + 1).map((n) => (
				<Touchable
					key={n}
					accessibilityLabel={`${label}: ${n} de ${total}`}
					accessibilityState={{ checked: n <= count }}
					disabled={disabled}
					haptic
					onPress={() => onChange(n === count ? n - 1 : n)}
					style={styles.mark}
				>
					<View
						style={[
							styles.dot,
							{ borderColor: tint },
							n <= count && { backgroundColor: tint },
						]}
					/>
				</Touchable>
			))}
		</View>
	);
}

// ── Combate ──────────────────────────────────────────────────────────

function Combat({ character, numbers, roll }: PageProps) {
	const { stats, attacks, passivePerception } = numbers;
	const extra = [
		passivePerception === null
			? null
			: { label: "Percepção passiva", value: String(passivePerception) },
		stats.spellDc.total > 0
			? { label: "CD de magia", value: String(stats.spellDc.total) }
			: null,
		stats.spellAttack.total !== 0
			? { label: "Ataque mágico", value: signed(stats.spellAttack.total) }
			: null,
	].filter((x) => x !== null);
	return (
		<SheetPage>
			{character.system === "ordem" ? (
				<OrdemAttacks character={character} />
			) : attacks.length > 0 ? (
				<View style={styles.stack}>
					{attacks.map((attack) => (
						<AttackCard
							key={attack.itemId}
							bonus={signed(attack.attackBonus)}
							character={character}
							detail={`Dano ${attack.formula}`}
							label={`${attack.name}, ${signed(attack.attackBonus)} para acertar, dano ${attack.formula}. Rolar ataque`}
							name={attack.name}
							onPress={() =>
								roll(attack.name, attack.attackBonus, attack.formula)
							}
						/>
					))}
				</View>
			) : (
				<Empty
					inline
					icon="flash-outline"
					title="Nenhuma arma equipada"
					message="Equipe uma arma na Mochila e o ataque aparece aqui, já calculado."
				/>
			)}
			{extra.length > 0 ? (
				<View style={styles.pair}>
					{extra.map((entry) => (
						<View key={entry.label} style={styles.extra}>
							<Text style={text.number}>{entry.value}</Text>
							<Text numberOfLines={1} style={text.label}>
								{entry.label}
							</Text>
						</View>
					))}
				</View>
			) : null}
			<LongText title="Proficiências" value={character.proficiencies} />
		</SheetPage>
	);
}

// ── Perícias ─────────────────────────────────────────────────────────

const proficiencyName = {
	none: "",
	half: "meia proficiência",
	proficient: "proficiente",
	expertise: "especialista",
};

/** Duas colunas: as 18 perícias cabem na tela de um celular comum. */
function Skills({ character, numbers, canEdit, save, roll }: PageProps) {
	if (character.system === "ordem")
		return (
			<SheetPage>
				<OrdemSkills
					canEdit={canEdit}
					character={character}
					save={save}
					scores={
						new Map(
							numbers.abilities.map(({ key, score }) => [
								key,
								Number(score) || 0,
							]),
						)
					}
				/>
			</SheetPage>
		);
	const half = Math.ceil(numbers.skills.length / 2);
	return (
		<SheetPage>
			<View style={styles.columns}>
				{[numbers.skills.slice(0, half), numbers.skills.slice(half)].map(
					(column) => (
						<View key={column[0]?.id} style={styles.flex}>
							{column.map((skill) => (
								<Touchable
									key={skill.id}
									accessibilityLabel={`${skill.name} ${signed(skill.modifier)} ${proficiencyName[skill.level]}. Rolar`}
									onPress={() => roll(skill.name, skill.modifier)}
									style={styles.skill}
								>
									<View
										style={[
											styles.proficiency,
											skill.level === "half" && styles.proficiencyHalf,
											(skill.level === "proficient" ||
												skill.level === "expertise") &&
												styles.proficiencyOn,
											skill.level === "expertise" && styles.proficiencyExpert,
										]}
									/>
									<Text
										maxFontSizeMultiplier={1.15}
										numberOfLines={1}
										style={[
											styles.skillName,
											skill.level === "none" && styles.skillNameOff,
										]}
									>
										{skill.name}
									</Text>
									<Text maxFontSizeMultiplier={1.15} style={styles.skillValue}>
										{signed(skill.modifier)}
									</Text>
								</Touchable>
							))}
						</View>
					),
				)}
			</View>
		</SheetPage>
	);
}

// ── Magias ───────────────────────────────────────────────────────────

function Magic({ character, canEdit, save }: PageProps) {
	const nav = useNav();
	const toast = useToast();
	const [open, setOpen] = useState<string | null>(null);
	const slots = spellSlotsOf(character);
	const ordem = character.system === "ordem";
	const spells = [...(character.spellsList ?? [])].sort(
		(a, b) => a.level - b.level || a.name.localeCompare(b.name, "pt-BR"),
	);
	// Nível com espaço, mas sem magia escolhida, também aparece.
	const groups = [
		...new Set([
			...spells.map((spell) => spell.level),
			...Object.keys(slots.slots).map(Number),
		]),
	].sort((a, b) => a - b);

	function change(target: number | "pact", spend: boolean) {
		const next = spend ? spendSlot(slots, target) : restoreSlot(slots, target);
		if (next) save({ spellSlotsState: next });
	}

	if (spells.length === 0 && !hasSpellSlots(slots) && !character.spells?.trim())
		return (
			<SheetPage>
				<Empty
					inline
					icon="sparkles-outline"
					title={ordem ? "Sem rituais" : "Sem magias"}
					message={
						ordem
							? "Os rituais que o agente conhece aparecem aqui."
							: "As magias e os espaços desta ficha aparecem aqui."
					}
					action={
						canEdit
							? ordem
								? "Escolher rituais"
								: "Escolher magias"
							: undefined
					}
					onAction={() =>
						nav.navigate("Compendium", {
							characterId: character.id,
							kind: "spell",
						})
					}
				/>
			</SheetPage>
		);

	function cast(name: string, level: number) {
		if (ordem) {
			const { effort } = ordemResources(character);
			const cost = ritualCost(level);
			if (effort.current < cost) {
				toast.show(`Faltam PE: ${name} custa ${cost}.`);
				return;
			}
			save(ordemResourcePatch(character, "effort", effort.current - cost));
			toast.show(`${name}: gastou ${cost} PE.`);
			return;
		}
		const target = pickSlotFor(slots, level);
		if (target === null) {
			toast.show("Sem espaço de magia para isso. Descanse ou recupere um.");
			return;
		}
		change(target, true);
		toast.show(
			`${name}: gastou um espaço ${target === "pact" ? "de Pacto" : `de ${target}º nível`}.`,
		);
	}

	return (
		<SheetPage>
			{canEdit ? (
				<View style={styles.pair}>
					<Button
						icon="book-outline"
						label={ordem ? "Livro de rituais" : "Livro de magias"}
						onPress={() =>
							nav.navigate("Compendium", {
								characterId: character.id,
								kind: "spell",
							})
						}
						style={styles.rest}
						variant="soft"
					/>
					{ordem ? null : (
						<Button
							icon="options-outline"
							label="Espaços e CD"
							onPress={() =>
								nav.navigate("Slots", { characterId: character.id })
							}
							style={styles.rest}
							variant="ghost"
						/>
					)}
				</View>
			) : null}
			{ordem ? <OrdemRitualNumbers character={character} /> : null}
			{slots.pact ? (
				<Section
					aside={
						<Slots
							disabled={!canEdit}
							label="Pacto"
							left={slots.pact.total - slots.pact.used}
							onRestore={() => change("pact", false)}
							onSpend={() => change("pact", true)}
							total={slots.pact.total}
						/>
					}
					title={`Pacto · ${slots.pact.level}º nível`}
				/>
			) : null}
			{groups.map((level) => (
				<Section
					key={level}
					aside={
						slots.slots[level] ? (
							<Slots
								disabled={!canEdit}
								label={`${level}º nível`}
								left={slots.slots[level].total - slots.slots[level].used}
								onRestore={() => change(level, false)}
								onSpend={() => change(level, true)}
								total={slots.slots[level].total}
							/>
						) : null
					}
					title={
						ordem
							? `${level || 1}º círculo · ${ritualCost(level || 1)} PE`
							: level === 0
								? "Truques"
								: `${level}º nível`
					}
				>
					<View style={styles.spells}>
						{spells
							.filter((spell) => spell.level === level)
							.map((spell) => {
								const expanded = open === spell.id;
								const look = schoolLook(spell.school);
								return (
									<View
										key={spell.id}
										style={[
											styles.spell,
											{ borderColor: fade(look.tint, expanded ? 0.55 : 0.24) },
										]}
									>
										<LinearGradient
											colors={[fade(look.tint, 0.2), fade(look.tint, 0.02)]}
											end={{ x: 0.8, y: 0 }}
											start={{ x: 0, y: 0 }}
											style={StyleSheet.absoluteFill}
										/>
										<Touchable
											accessibilityState={{ expanded }}
											onPress={() => setOpen(expanded ? null : spell.id)}
											style={[styles.spellHead, styles.spellTap]}
										>
											<View
												style={[
													styles.sigil,
													{ backgroundColor: fade(look.tint, 0.18) },
												]}
											>
												<Icon color={look.tint} name={look.icon} size={19} />
											</View>
											<View style={styles.flex}>
												<Text numberOfLines={1} style={text.strong}>
													{spell.name}
												</Text>
												{spell.school ? (
													<Text
														numberOfLines={1}
														style={[text.label, { color: look.tint }]}
													>
														{spell.school}
													</Text>
												) : null}
											</View>
											<Text numberOfLines={1} style={text.label}>
												{spell.casting_time}
											</Text>
										</Touchable>
										{expanded ? (
											<>
												<Text style={text.small}>{spellLine(spell)}</Text>
												<Text style={text.body}>{spell.description}</Text>
												{canEdit &&
												(ordem || (spell.level > 0 && hasSpellSlots(slots))) ? (
													<Button
														icon="sparkles"
														label="Conjurar"
														onPress={() => cast(spell.name, spell.level || 1)}
														style={styles.cast}
														variant="soft"
													/>
												) : null}
											</>
										) : null}
									</View>
								);
							})}
					</View>
				</Section>
			))}
			<LongText title="Anotações de magia" value={character.spells} />
		</SheetPage>
	);
}

/** Espaços como marcas: tocar numa cheia gasta, numa vazia recupera. */
function Slots({
	label,
	left,
	total,
	disabled,
	onSpend,
	onRestore,
}: {
	label: string;
	left: number;
	total: number;
	disabled: boolean;
	onSpend: () => void;
	onRestore: () => void;
}) {
	if (total > 5)
		return (
			<View style={styles.slots}>
				<IconButton
					disabled={disabled || left === 0}
					icon="remove"
					label={`Gastar espaço: ${label}`}
					onPress={onSpend}
				/>
				<Text style={text.number}>
					{left}/{total}
				</Text>
				<IconButton
					disabled={disabled || left === total}
					icon="add"
					label={`Recuperar espaço: ${label}`}
					onPress={onRestore}
				/>
			</View>
		);
	return (
		<View
			accessibilityLabel={`${label}: ${left} de ${total} espaços`}
			style={styles.slots}
		>
			{Array.from({ length: total }, (_, i) => i).map((i) => {
				const full = i < left;
				return (
					<Touchable
						key={i}
						accessibilityLabel={`${full ? "Gastar" : "Recuperar"} espaço: ${label}`}
						disabled={disabled}
						haptic
						onPress={full ? onSpend : onRestore}
						style={styles.slot}
					>
						<Ionicons
							name={full ? "flame" : "flame-outline"}
							size={21}
							color={full ? color.primary : color.mutedForeground}
						/>
					</Touchable>
				);
			})}
		</View>
	);
}

// ── Mochila ──────────────────────────────────────────────────────────

function Bag({ character, items, canEdit, save }: PageProps) {
	const nav = useNav();
	const toast = useToast();
	const inventory = character.inventoryList ?? [];
	const equipped = inventory.filter((entry) => entry.location === "equipped");
	const carried = inventory.filter((entry) => entry.location === "backpack");
	const stored = inventory.filter((entry) => entry.location === "mount_stash");

	function toggle(entry: InventoryItem) {
		const item = entry.campaignItemId
			? items.get(entry.campaignItemId)
			: undefined;
		if (entry.location === "equipped") {
			save({ inventoryList: unequipEntry(inventory, entry.id) });
			return;
		}
		const slot = item
			? defaultSlotFor(
					item,
					inventory.flatMap((e) => {
						const linked = e.campaignItemId && items.get(e.campaignItemId);
						return linked ? [{ entry: e, item: linked }] : [];
					}),
				)
			: undefined;
		if (item && slot) {
			const result = equipEntryInSlot(inventory, items, entry.id, slot);
			save({ inventoryList: result.inventory });
			if (result.attunementFull)
				toast.show("Equipado sem sintonizar: o limite de itens já foi usado.");
			else if (result.displaced)
				toast.show(`${result.displaced.name} voltou para a mochila.`);
			return;
		}
		save({
			inventoryList: inventory.map((e) =>
				e.id === entry.id ? { ...e, location: "equipped" as const } : e,
			),
		});
	}

	const line = (entry: InventoryItem) => {
		const item = entry.campaignItemId
			? items.get(entry.campaignItemId)
			: undefined;
		const on = entry.location === "equipped";
		// Corda e poção não se vestem; quem quiser ainda equipa abrindo o item.
		const wearable =
			item || entry.category === "weapon" || entry.category === "armor";
		const detail = [
			...new Set([
				on && entry.slot ? EQUIP_SLOT_LABELS[entry.slot] : null,
				entry.isAttuned ? "Sintonizado" : null,
				item?.type,
				character.system === "ordem"
					? `Categoria ${ORDEM_CATEGORY_LABELS[ordemItemCategory(entry)]}`
					: null,
				character.system === "ordem"
					? formatSpaces(ordemItemSpaces(entry) * (entry.quantity || 1))
					: null,
			]),
		].filter(Boolean);
		return (
			<View key={entry.id} style={styles.row}>
				<Touchable
					accessibilityLabel={`${entry.name}, quantidade ${entry.quantity}`}
					onPress={() =>
						canEdit
							? nav.navigate("InventoryItem", {
									characterId: character.id,
									entryId: entry.id,
								})
							: item
								? nav.navigate("Detail", { kind: "item", id: item.id })
								: undefined
					}
					style={styles.bagMain}
				>
					<Text numberOfLines={1} style={text.strong}>
						{item?.name ?? entry.name}
						{entry.quantity > 1 ? (
							<Text style={text.small}>{`  ×${entry.quantity}`}</Text>
						) : null}
					</Text>
					{detail.length > 0 ? (
						<Text numberOfLines={1} style={text.small}>
							{detail.join(" · ")}
						</Text>
					) : null}
				</Touchable>
				{canEdit && (on || wearable) ? (
					<Touchable
						accessibilityLabel={
							on ? `Tirar ${entry.name}` : `Equipar ${entry.name}`
						}
						onPress={() => {
							tap();
							toggle(entry);
						}}
						style={styles.equip}
					>
						<Text maxFontSizeMultiplier={1.15} style={styles.equipText}>
							{on ? "Tirar" : "Equipar"}
						</Text>
					</Touchable>
				) : null}
			</View>
		);
	};

	return (
		<SheetPage>
			{canEdit || character.currency?.trim() ? (
				<View style={styles.bagTop}>
					<Touchable
						accessibilityHint={canEdit ? "Altera o dinheiro" : undefined}
						disabled={!canEdit}
						onPress={() =>
							nav.navigate("QuickEdit", {
								characterId: character.id,
								field: "currency",
							})
						}
						solid
						style={[styles.flex, styles.moneyArea]}
					>
						<Text style={text.label}>Dinheiro</Text>
						<Text
							numberOfLines={2}
							style={[
								styles.money,
								character.currency?.trim() ? null : styles.moneyNone,
							]}
						>
							{character.currency?.trim() || "Anotar"}
						</Text>
					</Touchable>
					{canEdit ? (
						<Button
							icon="add"
							label="Adicionar"
							onPress={() =>
								nav.navigate("InventoryItem", { characterId: character.id })
							}
							variant="soft"
						/>
					) : null}
				</View>
			) : null}
			{character.system === "ordem" && inventory.length > 0 ? (
				<OrdemCarry character={character} />
			) : null}
			{inventory.length === 0 && !character.equipment?.trim() ? (
				<Empty
					inline
					icon="bag-outline"
					title="Mochila vazia"
					message="Itens, armas e tesouros deste personagem ficam aqui."
				/>
			) : null}
			{equipped.length > 0 ? (
				<Section title="Equipado">
					<View>{equipped.map(line)}</View>
				</Section>
			) : null}
			{carried.length > 0 ? (
				<Section title="Na mochila">
					<View>{carried.map(line)}</View>
				</Section>
			) : null}
			{stored.length > 0 ? (
				<Section title="Guardado">
					<View>{stored.map(line)}</View>
				</Section>
			) : null}
			<LongText title="Equipamento" value={character.equipment} />
		</SheetPage>
	);
}

// ── História ─────────────────────────────────────────────────────────

const storyFields: [keyof Character & string, string][] = [
	["notes", "Anotações"],
	["personalityTraits", "Personalidade"],
	["ideals", "Ideais"],
	["bonds", "Vínculos"],
	["flaws", "Defeitos"],
	["appearance", "Aparência"],
	["languages", "Idiomas"],
];

function Story({ character, canEdit, save }: PageProps) {
	const nav = useNav();
	const everyone = useEntities("character").items;
	const family = (character.familyRelations ?? []).flatMap((relation) => {
		const person = everyone.find((c) => c.id === relation.relatedCharacterId);
		// Parente de ficha que esta pessoa não vê, ou laço secreto: não aparece.
		return person && (canEdit || !relation.isSecret)
			? [{ relation, person }]
			: [];
	});
	const ordem = character.system === "ordem";
	const facts = [
		[ordem ? "Origem" : "Raça", character.race],
		["Antecedente", character.background],
		ordem
			? [
					"Prestígio",
					String(
						character.systemFields?.prestigio || character.alignment || "",
					),
				]
			: ["Tendência", character.alignment],
		[
			"Patente",
			ordem ? ordemPatenteInfo(character.systemFields?.patente).label : "",
		],
		["Jogador", character.playerName],
		["XP", character.xp ? String(character.xp) : ""],
		["Idade", character.age],
		["Altura", character.height],
		["Peso", character.weight],
		["Olhos", character.eyes],
		["Cabelo", character.hair],
		["Pele", character.skin],
		...systemFields(character.system)
			// A defesa já está no topo da ficha.
			.filter((field) => field.type === "text" && field.key !== "defesa")
			.map((field) => [field.label, character.systemFields?.[field.key] ?? ""]),
	].filter(
		// A ficha importada repete a origem no campo do sistema.
		([label, value], index, all) =>
			value?.trim() &&
			all.findIndex(([name, own]) => name === label && own?.trim()) === index,
	);
	const filled = storyFields.filter(([key]) => read(character, key));
	const feats = character.featsList ?? [];
	return (
		<SheetPage>
			{facts.length > 0 ? (
				<Card style={styles.facts}>
					{facts.map(([label, value]) => (
						<View key={label} style={styles.fact}>
							<Text style={text.label}>{label}</Text>
							<Text numberOfLines={2} style={text.strong}>
								{value}
							</Text>
						</View>
					))}
				</Card>
			) : null}
			{canEdit ? (
				<View style={styles.pair}>
					<Button
						icon="pencil-outline"
						label="Anotar"
						onPress={() =>
							nav.navigate("QuickEdit", {
								characterId: character.id,
								field: "notes",
							})
						}
						style={styles.rest}
						variant="soft"
					/>
					<Button
						icon="ribbon-outline"
						label={ordem ? "Poderes" : "Talentos"}
						onPress={() =>
							nav.navigate("Compendium", {
								characterId: character.id,
								kind: "feat",
							})
						}
						style={styles.rest}
						variant="ghost"
					/>
					<Button
						icon="people-outline"
						label="Família"
						onPress={() =>
							nav.navigate("Relation", { characterId: character.id })
						}
						style={styles.rest}
						variant="ghost"
					/>
				</View>
			) : null}
			{feats.length > 0 ? (
				<Section title={ordem ? "Poderes" : "Talentos"}>
					<View style={styles.stack}>
						{feats.map((feat) => (
							<LongText
								key={feat.id}
								title={feat.name}
								value={feat.description || feat.category || "Sem descrição."}
							/>
						))}
					</View>
				</Section>
			) : null}
			{family.length > 0 ? (
				<Section
					action="Ver árvore"
					onAction={() => nav.navigate("Family", { characterId: character.id })}
					title="Família"
				>
					<View>
						{family.map(({ relation, person }) => (
							<View key={relation.id} style={styles.row}>
								<Touchable
									onPress={() => nav.push("Sheet", { id: person.id })}
									style={styles.relative}
								>
									<CharacterAvatar character={person} size={42} />
									<View style={styles.flex}>
										<Text numberOfLines={1} style={text.strong}>
											{person.characterName}
										</Text>
										<Text numberOfLines={1} style={text.small}>
											{[
												relationNames[relation.kind],
												relation.isSecret ? "secreto" : "",
												relation.note,
											]
												.filter(Boolean)
												.join(" · ")}
										</Text>
									</View>
								</Touchable>
								{canEdit ? (
									<IconButton
										icon="close"
										label={`Desfazer laço com ${person.characterName}`}
										onPress={() =>
											save({
												familyRelations: character.familyRelations.filter(
													(r) => r.id !== relation.id,
												),
											})
										}
										tint={color.mutedForeground}
									/>
								) : null}
							</View>
						))}
					</View>
				</Section>
			) : null}
			{filled.map(([key, label]) => (
				<LongText key={key} title={label} value={read(character, key)} />
			))}
			{systemFields(character.system)
				.filter((field) => field.type === "textarea")
				.map((field) => (
					<LongText
						key={field.key}
						title={field.label}
						value={character.systemFields?.[field.key]}
					/>
				))}
			{(character.sheetLayout?.modules ?? [])
				.filter((module) => module.kind === "customText" && module.enabled)
				.map((module) => (
					<LongText
						key={module.id}
						title={module.title}
						value={module.content}
					/>
				))}
			{/* Modelos de ficha montados no site só existem lá. */}
			{character.customTemplateId ? (
				<Button
					icon="open-outline"
					label="Abrir a ficha personalizada"
					onPress={() =>
						nav.navigate("Web", {
							path: `/sheets/${character.id}`,
							title: character.characterName || "Ficha",
						})
					}
					variant="ghost"
				/>
			) : null}
		</SheetPage>
	);
}

/** Texto longo entra dobrado: a pessoa abre só o que quer ler. */
export function LongText({ title, value }: { title: string; value?: string }) {
	const [open, setOpen] = useState(false);
	const body = value?.trim();
	if (!body) return null;
	const long = body.length > 175 || body.split("\n").length > 3;
	const content = (
		<>
			<View style={styles.spellHead}>
				<Text style={[text.label, styles.flex]}>{title}</Text>
				{long ? (
					<Ionicons
						name={open ? "chevron-up" : "chevron-down"}
						size={16}
						color={color.mutedForeground}
					/>
				) : null}
			</View>
			<Text numberOfLines={open || !long ? undefined : 3} style={text.body}>
				{body}
			</Text>
		</>
	);
	return long ? (
		<Touchable
			accessibilityState={{ expanded: open }}
			onPress={() => setOpen(!open)}
			style={styles.longText}
		>
			{content}
		</Touchable>
	) : (
		<View style={styles.longText}>{content}</View>
	);
}

const styles = StyleSheet.create({
	equip: {
		minHeight: 44,
		justifyContent: "center",
		paddingHorizontal: 14,
		borderRadius: radius.md,
		backgroundColor: color.elevated,
	},
	equipText: {
		color: color.mutedForeground,
		fontFamily: font.semibold,
		fontSize: 13,
	},
	flex: { flex: 1, minWidth: 0 },
	screen: { flex: 1, backgroundColor: color.background },
	bar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 4 },
	vitals: {
		flexDirection: "row",
		alignItems: "stretch",
		gap: 6,
		paddingHorizontal: gutter,
	},
	hp: {
		flex: 1,
		minWidth: 104,
		minHeight: 52,
		justifyContent: "center",
		gap: 5,
		paddingHorizontal: 10,
		borderRadius: radius.md,
		backgroundColor: color.elevated,
		opacity: 1,
	},
	hpLine: { flexDirection: "row", alignItems: "baseline", gap: 4 },
	hpValue: { ...text.number, fontSize: 21 },
	temp: { color: color.info, fontFamily: font.semibold, fontSize: 13 },
	vitalWide: { flex: 1.5 },
	vital: {
		width: 52,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: radius.md,
		backgroundColor: color.elevated,
	},
	vitalValue: { ...text.number, fontSize: 17 },
	vitalLabel: { ...text.label, fontSize: 11 },
	tabStrip: {
		flexGrow: 0,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	tabs: { paddingHorizontal: 8 },
	tab: {
		minHeight: 44,
		paddingHorizontal: 12,
		justifyContent: "center",
		alignItems: "center",
	},
	tabLabel: {
		color: color.mutedForeground,
		fontFamily: font.medium,
		fontSize: 14,
	},
	tabLabelOn: { color: color.foreground, fontFamily: font.semibold },
	tabLine: {
		position: "absolute",
		bottom: 0,
		left: 0,
		height: 3,
		borderRadius: 2,
		backgroundColor: color.primary,
	},
	rest: { flex: 1, paddingHorizontal: 8 },
	pair: { flexDirection: "row", gap: 10 },
	abilities: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	ability: { flexBasis: "30%", flexGrow: 1 },
	abilityMain: {
		height: 116,
		alignItems: "center",
		justifyContent: "center",
		paddingBottom: 10,
	},
	save: {
		minHeight: 44,
		marginTop: -4,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: 5,
	},
	saveText: {
		color: color.foreground,
		fontFamily: font.semibold,
		fontSize: 14,
		fontVariant: ["tabular-nums"],
	},
	deaths: { gap: 2, borderColor: color.destructive },
	marks: { flexDirection: "row", alignItems: "center" },
	mark: {
		width: 44,
		height: 44,
		alignItems: "center",
		justifyContent: "center",
	},
	dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2 },
	resources: { paddingVertical: 4, paddingRight: 4 },
	slots: { flexDirection: "row", alignItems: "center", marginRight: -8 },
	slot: {
		width: 36,
		height: 44,
		alignItems: "center",
		justifyContent: "center",
		opacity: 1,
	},
	row: {
		minHeight: 60,
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	extra: {
		flex: 1,
		gap: 2,
		padding: 12,
		alignItems: "center",
		borderRadius: radius.md,
		backgroundColor: color.card,
	},
	columns: { flexDirection: "row", gap: 16 },
	skill: {
		minHeight: 46,
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	proficiency: {
		width: 8,
		height: 8,
		borderRadius: 4,
		borderWidth: 1,
		borderColor: color.mutedForeground,
	},
	proficiencyHalf: {
		borderColor: color.primary,
		backgroundColor: color.primaryMuted,
	},
	proficiencyOn: {
		borderColor: color.primary,
		backgroundColor: color.primary,
	},
	proficiencyExpert: { height: 16 },
	skillName: {
		flex: 1,
		color: color.foreground,
		fontFamily: font.medium,
		fontSize: 13.5,
	},
	skillNameOff: {
		color: color.mutedForeground,
		fontFamily: font.regular,
	},
	skillValue: {
		color: color.foreground,
		fontFamily: font.semibold,
		fontSize: 15,
		fontVariant: ["tabular-nums"],
	},
	spell: {
		gap: 8,
		overflow: "hidden",
		padding: 12,
		borderRadius: radius.md,
		borderWidth: 1,
		backgroundColor: color.card,
	},
	spells: { gap: 8 },
	spellTap: { minHeight: 44 },
	sigil: {
		width: 38,
		height: 38,
		borderRadius: 19,
		alignItems: "center",
		justifyContent: "center",
	},
	spellHead: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
	},
	bagTop: { flexDirection: "row", alignItems: "center", gap: 12 },
	moneyArea: { minHeight: 48, justifyContent: "center" },
	moneyNone: { color: color.mutedForeground },
	relative: {
		flex: 1,
		minHeight: 60,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
	},
	cast: { marginTop: 4 },
	money: { ...text.strong, color: color.warning },
	bagMain: { flex: 1, minWidth: 0, minHeight: 60, justifyContent: "center" },
	facts: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
	fact: { flexBasis: "45%", flexGrow: 1, gap: 2 },
	longText: {
		gap: 6,
		padding: 14,
		borderRadius: radius.lg,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: color.border,
		backgroundColor: color.card,
	},
	stack: { gap: 10 },
});
