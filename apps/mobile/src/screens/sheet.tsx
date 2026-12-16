import Ionicons from "@expo/vector-icons/Ionicons";
import type { RouteProp } from "@react-navigation/native";
import { type ReactNode, useMemo, useRef, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import PagerView from "react-native-pager-view";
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
	restoreSlot,
	shortRestSlots,
	speedUnitOf,
	spellSlotsOf,
	spendSlot,
	unequipEntry,
} from "@/core/rules";
import type { Character, InventoryItem, Item } from "@/lib/store/types";
import { systemSpeedUnit } from "@/lib/system-attributes";
import {
	mergeTableResources,
	normalizeTableResources,
	setInspiration,
} from "@/lib/table-resources";
import {
	classLine,
	healthMax,
	rollD20,
	type SheetNumbers,
	sheetNumbers,
	signed,
} from "../character";
import { useCanEdit, useEntity, useItemsById, useSaveEntity } from "../data";
import { read } from "../entities";
import { type StackParams, useNav } from "../navigation";
import { color, font, gutter, radius, text } from "../theme";
import {
	Avatar,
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

interface PageProps {
	character: Character;
	numbers: SheetNumbers;
	items: ReadonlyMap<string, Item>;
	canEdit: boolean;
	save: (patch: Partial<Character>) => void;
	roll: (label: string, modifier: number) => void;
}

export function SheetScreen({
	route,
}: {
	route: RouteProp<StackParams, "Sheet">;
}) {
	const nav = useNav();
	const toast = useToast();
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
		roll: (label, modifier) => {
			tap();
			toast.show(rollD20(label, modifier));
		},
	};

	const pages: { key: string; label: string; body: ReactNode }[] = [
		{ key: "summary", label: "Resumo", body: <Summary {...props} /> },
		{ key: "combat", label: "Combate", body: <Combat {...props} /> },
		...(numbers.skills.length > 0
			? [{ key: "skills", label: "Perícias", body: <Skills {...props} /> }]
			: []),
		{ key: "magic", label: "Magias", body: <Magic {...props} /> },
		{ key: "bag", label: "Mochila", body: <Bag {...props} /> },
		{ key: "story", label: "História", body: <Story {...props} /> },
	];

	return (
		<View style={styles.screen}>
			<Header character={character} numbers={numbers} canEdit={canEdit} />
			<Pages pages={pages} />
		</View>
	);
}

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

/** Fica sempre à vista: quem é, quanto de vida tem e os números do combate. */
function Header({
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
	const name = character.characterName || "Sem nome";
	return (
		<View style={styles.header}>
			<HeaderBar onBack={() => nav.goBack()}>
				<Avatar name={name} size={44} uri={character.imageUrl} />
				<View style={styles.headerName}>
					<Text
						accessibilityRole="header"
						maxFontSizeMultiplier={1.2}
						numberOfLines={1}
						style={text.heading}
					>
						{name}
					</Text>
					<Text
						maxFontSizeMultiplier={1.2}
						numberOfLines={1}
						style={text.small}
					>
						{classLine(character)}
					</Text>
				</View>
				{canEdit ? (
					<IconButton
						icon="create-outline"
						label="Editar ficha"
						onPress={() => nav.navigate("EditCharacter", { id: character.id })}
					/>
				) : null}
			</HeaderBar>
			<View style={styles.vitals}>
				<Touchable
					accessibilityLabel={`Pontos de vida: ${character.health} de ${max}${temp ? `, mais ${temp} temporários` : ""}`}
					accessibilityHint={canEdit ? "Abre o ajuste de vida" : undefined}
					disabled={!canEdit}
					haptic
					onPress={() => nav.navigate("Hp", { id: character.id })}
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
				<Vital label="CA" value={String(stats.ac.total)} />
				<Vital label="Inic." value={signed(stats.initiative.total)} />
				<Vital label="Desl." value={formatSpeed(stats.speed.total, unit)} />
				<Vital label="Prof." value={signed(proficiency)} />
			</View>
		</View>
	);
}

function Vital({ label, value }: { label: string; value: string }) {
	return (
		<View
			accessible
			accessibilityLabel={`${label} ${value}`}
			style={styles.vital}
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
}: {
	pages: { key: string; label: string; body: ReactNode }[];
}) {
	const pager = useRef<PagerView>(null);
	const strip = useRef<ScrollView>(null);
	const offsets = useRef<number[]>([]);
	const [index, setIndex] = useState(0);

	function settle(next: number) {
		setIndex(next);
		strip.current?.scrollTo({
			x: Math.max(0, (offsets.current[next] ?? 0) - 90),
		});
	}

	return (
		<>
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
							offsets.current[i] = nativeEvent.layout.x;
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
							<View style={[styles.tabLine, i === index && styles.tabLineOn]} />
						</Touchable>
					</View>
				))}
			</ScrollView>
			<PagerView
				ref={pager}
				onPageSelected={({ nativeEvent }) => settle(nativeEvent.position)}
				style={styles.flex}
			>
				{pages.map((page) => (
					<View key={page.key} collapsable={false} style={styles.flex}>
						{page.body}
					</View>
				))}
			</PagerView>
		</>
	);
}

function Page({ children }: { children: ReactNode }) {
	const insets = useSafeAreaInsets();
	return (
		<ScrollView
			contentContainerStyle={[
				styles.page,
				{ paddingBottom: insets.bottom + 24 },
			]}
		>
			{children}
		</ScrollView>
	);
}

// ── Resumo ───────────────────────────────────────────────────────────

function Summary({ character, numbers, canEdit, save, roll }: PageProps) {
	const resources = normalizeTableResources(character.tableResources);
	const hitDice = hitDiceTotal(character.hitDice);
	const hitDiceUsed = Math.min(character.hitDiceUsed ?? 0, hitDice);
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
		<Page>
			<View style={styles.abilities}>
				{numbers.abilities.map((ability) => (
					<View key={ability.key} style={styles.ability}>
						<Touchable
							accessibilityLabel={`${ability.label} ${ability.score}${ability.modifier === null ? "" : `, modificador ${signed(ability.modifier)}. Rolar teste`}`}
							disabled={ability.modifier === null}
							onPress={() => roll(ability.label, ability.modifier ?? 0)}
							style={[
								styles.abilityMain,
								ability.modifier === null && styles.opaque,
							]}
						>
							<Text maxFontSizeMultiplier={1.15} style={text.label}>
								{ability.label}
							</Text>
							<Text maxFontSizeMultiplier={1.15} style={styles.abilityValue}>
								{ability.modifier === null
									? ability.score
									: signed(ability.modifier)}
							</Text>
							{ability.modifier === null ? null : (
								<Text maxFontSizeMultiplier={1.15} style={text.label}>
									{ability.score}
								</Text>
							)}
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
										ability.proficient ? color.primary : color.mutedForeground
									}
								/>
								<Text maxFontSizeMultiplier={1.15} style={styles.saveText}>
									{signed(ability.save)}
								</Text>
							</Touchable>
						)}
					</View>
				))}
			</View>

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

			<Card style={styles.resources}>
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
				{hitDice > 0 ? (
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
			</Card>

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
		</Page>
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
		<Page>
			{attacks.length > 0 ? (
				<View>
					{attacks.map((attack) => (
						<Touchable
							key={attack.itemId}
							accessibilityLabel={`${attack.name}, ${signed(attack.attackBonus)} para acertar, dano ${attack.formula}. Rolar ataque`}
							onPress={() => roll(attack.name, attack.attackBonus)}
							style={styles.row}
						>
							<View style={styles.flex}>
								<Text numberOfLines={1} style={text.strong}>
									{attack.name}
								</Text>
								<Text numberOfLines={1} style={text.small}>
									Dano {attack.formula}
								</Text>
							</View>
							<Text style={styles.bonus}>{signed(attack.attackBonus)}</Text>
							<Ionicons
								name="dice-outline"
								size={20}
								color={color.mutedForeground}
							/>
						</Touchable>
					))}
				</View>
			) : (
				<Empty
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
		</Page>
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
function Skills({ numbers, roll }: PageProps) {
	const half = Math.ceil(numbers.skills.length / 2);
	return (
		<Page>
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
		</Page>
	);
}

// ── Magias ───────────────────────────────────────────────────────────

function Magic({ character, canEdit, save }: PageProps) {
	const [open, setOpen] = useState<string | null>(null);
	const slots = spellSlotsOf(character);
	const levels = Object.entries(slots.slots);
	const spells = [...(character.spellsList ?? [])].sort(
		(a, b) => a.level - b.level || a.name.localeCompare(b.name, "pt-BR"),
	);
	const groups = [...new Set(spells.map((spell) => spell.level))];

	function change(target: number | "pact", spend: boolean) {
		const next = spend ? spendSlot(slots, target) : restoreSlot(slots, target);
		if (next) save({ spellSlotsState: next });
	}

	if (spells.length === 0 && !hasSpellSlots(slots) && !character.spells?.trim())
		return (
			<Empty
				icon="sparkles-outline"
				title="Sem magias"
				message="As magias e os espaços desta ficha aparecem aqui."
			/>
		);

	return (
		<Page>
			{hasSpellSlots(slots) ? (
				<Card style={styles.slots}>
					{levels.map(([level, slot]) => (
						<SlotRow
							key={level}
							disabled={!canEdit}
							label={`${level}º nível`}
							left={slot.total - slot.used}
							onRestore={() => change(Number(level), false)}
							onSpend={() => change(Number(level), true)}
							total={slot.total}
						/>
					))}
					{slots.pact ? (
						<SlotRow
							disabled={!canEdit}
							label={`Pacto (${slots.pact.level}º)`}
							left={slots.pact.total - slots.pact.used}
							onRestore={() => change("pact", false)}
							onSpend={() => change("pact", true)}
							total={slots.pact.total}
						/>
					) : null}
				</Card>
			) : null}
			{groups.map((level) => (
				<Section
					key={level}
					title={level === 0 ? "Truques" : `${level}º nível`}
				>
					<View>
						{spells
							.filter((spell) => spell.level === level)
							.map((spell) => {
								const expanded = open === spell.id;
								return (
									<Touchable
										key={spell.id}
										accessibilityState={{ expanded }}
										onPress={() => setOpen(expanded ? null : spell.id)}
										style={styles.spell}
									>
										<View style={styles.spellHead}>
											<Text
												numberOfLines={1}
												style={[text.strong, styles.flex]}
											>
												{spell.name}
											</Text>
											<Text numberOfLines={1} style={text.label}>
												{spell.casting_time}
											</Text>
										</View>
										{expanded ? (
											<>
												<Text style={text.small}>
													{[
														spell.school,
														spell.range,
														spell.duration,
														spell.components,
													]
														.filter(Boolean)
														.join(" · ")}
												</Text>
												<Text style={text.body}>{spell.description}</Text>
											</>
										) : null}
									</Touchable>
								);
							})}
					</View>
				</Section>
			))}
			<LongText title="Anotações de magia" value={character.spells} />
		</Page>
	);
}

function SlotRow({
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
	return (
		<Stepper
			disabled={disabled}
			label={label}
			onMinus={left > 0 ? onSpend : undefined}
			onPlus={left < total ? onRestore : undefined}
			value={`${left}/${total}`}
		/>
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
		const detail = [
			...new Set([
				on && entry.slot ? EQUIP_SLOT_LABELS[entry.slot] : null,
				entry.isAttuned ? "Sintonizado" : null,
				item?.type,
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
				{canEdit ? (
					<IconButton
						icon={on ? "shield-checkmark" : "shield-outline"}
						label={on ? `Guardar ${entry.name}` : `Equipar ${entry.name}`}
						onPress={() => {
							tap();
							toggle(entry);
						}}
						tint={on ? color.primary : color.mutedForeground}
					/>
				) : null}
			</View>
		);
	};

	return (
		<Page>
			{canEdit || character.currency?.trim() ? (
				<View style={styles.bagTop}>
					<View style={styles.flex}>
						{character.currency?.trim() ? (
							<>
								<Text style={text.label}>Dinheiro</Text>
								<Text numberOfLines={2} style={styles.money}>
									{character.currency.trim()}
								</Text>
							</>
						) : null}
					</View>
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
			{inventory.length === 0 && !character.equipment?.trim() ? (
				<Empty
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
		</Page>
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

function Story({ character }: PageProps) {
	const nav = useNav();
	const facts = [
		["Raça", character.race],
		["Antecedente", character.background],
		["Tendência", character.alignment],
		["Jogador", character.playerName],
	].filter(([, value]) => value?.trim());
	const filled = storyFields.filter(([key]) => read(character, key));
	const feats = character.featsList ?? [];
	return (
		<Page>
			{facts.length > 0 ? (
				<View style={styles.facts}>
					{facts.map(([label, value]) => (
						<View key={label} style={styles.fact}>
							<Text style={text.label}>{label}</Text>
							<Text numberOfLines={2} style={text.strong}>
								{value}
							</Text>
						</View>
					))}
				</View>
			) : null}
			{feats.length > 0 ? (
				<LongText
					title="Talentos"
					value={feats.map((feat) => `• ${feat.name}`).join("\n")}
				/>
			) : null}
			{filled.map(([key, label]) => (
				<LongText key={key} title={label} value={read(character, key)} />
			))}
			<Button
				icon="open-outline"
				label="Ficha completa"
				onPress={() =>
					nav.navigate("Web", {
						path: `/sheets/${character.id}`,
						title: character.characterName || "Ficha",
					})
				}
				variant="ghost"
			/>
		</Page>
	);
}

/** Texto longo entra dobrado: a pessoa abre só o que quer ler. */
export function LongText({ title, value }: { title: string; value?: string }) {
	const [open, setOpen] = useState(false);
	const body = value?.trim();
	if (!body) return null;
	const long = body.length > 160 || body.split("\n").length > 3;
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
	flex: { flex: 1, minWidth: 0 },
	screen: { flex: 1, backgroundColor: color.background },
	opaque: { opacity: 1 },
	bar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 4 },
	header: { backgroundColor: color.card, gap: 10, paddingBottom: 10 },
	headerName: { flex: 1, minWidth: 0, marginLeft: 10 },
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
		backgroundColor: color.card,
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
		left: 12,
		right: 12,
		height: 2,
		borderRadius: 1,
	},
	tabLineOn: { backgroundColor: color.primary },
	page: { flexGrow: 1, gap: 16, padding: gutter },
	rest: { flex: 1, paddingHorizontal: 8 },
	pair: { flexDirection: "row", gap: 10 },
	abilities: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	ability: {
		flexBasis: "30%",
		flexGrow: 1,
		borderRadius: radius.lg,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: color.border,
		backgroundColor: color.card,
		overflow: "hidden",
	},
	abilityMain: { alignItems: "center", paddingTop: 9, paddingBottom: 6 },
	abilityValue: {
		...text.number,
		fontSize: 25,
		lineHeight: 31,
	},
	save: {
		minHeight: 44,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: 5,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: color.border,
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
	slots: { paddingVertical: 4, paddingRight: 4 },
	row: {
		minHeight: 60,
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	bonus: { ...text.number, color: color.primary },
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
		minHeight: 48,
		paddingVertical: 12,
		gap: 6,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	spellHead: { flexDirection: "row", alignItems: "center", gap: 10 },
	bagTop: { flexDirection: "row", alignItems: "center", gap: 12 },
	money: { ...text.strong, color: color.warning },
	bagMain: { flex: 1, minWidth: 0, minHeight: 60, justifyContent: "center" },
	facts: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
	fact: { flexBasis: "45%", flexGrow: 1, gap: 2 },
	longText: { gap: 4, minHeight: 44 },
});
