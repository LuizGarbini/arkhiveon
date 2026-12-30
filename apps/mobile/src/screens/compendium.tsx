import type { RouteProp } from "@react-navigation/native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useDeferredValue, useMemo, useState } from "react";
import { FlatList, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { normalizeSpellSlots, spellSlotsOf } from "@/core/rules";
import { ORDEM_FEATS_SEED, ORDEM_SPELLS_SEED } from "@/lib/ordem/presets";
import {
	normalizeSpellSearch,
	sameSpell,
	spellSearchName,
} from "@/lib/spell-catalog";
import type {
	Character,
	Feat,
	Spell,
	SpellSlotsState,
} from "@/lib/store/types";
import { db } from "../backend";
import { useEntity, useSaveEntity } from "../data";
import type { FieldSpec } from "../entities";
import {
	Fields,
	FormFrame,
	NumberField,
	TextField,
	type Values,
} from "../fields";
import { Icon } from "../icon";
import { type StackParams, useNav } from "../navigation";
import { useUserId } from "../session";
import { color, font, gutter, radius, text } from "../theme";
import {
	Button,
	Empty,
	Failure,
	IconButton,
	ScreenHeader,
	SearchField,
	SkeletonRows,
	Stepper,
	Touchable,
	tap,
	useToast,
} from "../ui";

import { fade, schoolLook } from "../world-art";

type Entry = Spell | Feat;
const isSpell = (entry: Entry): entry is Spell => "casting_time" in entry;
const tables = { spell: "spells", feat: "feats" } as const;

export const spellLine = (spell: Spell) =>
	[spell.school, spell.range, spell.duration, spell.components]
		.filter(Boolean)
		.join(" · ");
export const featLine = (feat: Feat) =>
	[
		// Parte do livro veio do banco com a categoria em inglês.
		feat.category === "general" ? "Geral" : feat.category,
		feat.prerequisites,
		feat.ability_increase,
	]
		.filter(Boolean)
		.join(" · ");

/** O servidor entrega até mil linhas por vez; o livro de magias tem mais. */
async function loadAll(
	kind: "spell" | "feat",
	system: string,
): Promise<Entry[]> {
	const systems =
		system === "dnd2024" && kind === "spell" ? ["dnd5e", "dnd2024"] : [system];
	const rows: Entry[] = [];
	for (let from = 0; ; from += 1000) {
		const { data, error } = await db()
			.from(tables[kind] as "spells")
			.select("*")
			.in("system", systems)
			.order("name")
			.order("id")
			.range(from, from + 999);
		if (error) throw error;
		rows.push(...(data as unknown as Entry[]));
		if (data.length < 1000) break;
	}
	if (system === "ordem")
		rows.unshift(...(kind === "spell" ? ORDEM_SPELLS_SEED : ORDEM_FEATS_SEED));
	return rows;
}

const listOf = (character: Character, kind: "spell" | "feat"): Entry[] =>
	(kind === "spell" ? character.spellsList : character.featsList) ?? [];
const listKey = { spell: "spellsList", feat: "featsList" } as const;

/** Livro de magias ou talentos: tocar lê, o botão da direita põe na ficha. */
export function CompendiumScreen({
	route,
}: {
	route: RouteProp<StackParams, "Compendium">;
}) {
	const { characterId, kind } = route.params;
	const nav = useNav();
	const toast = useToast();
	const insets = useSafeAreaInsets();
	const { entity: character } = useEntity("character", characterId);
	const { update } = useSaveEntity();
	const system = character?.system ?? "";
	const query = useQuery({
		queryKey: ["compendium", kind, system],
		enabled: character !== undefined,
		staleTime: 60 * 60_000,
		queryFn: () => loadAll(kind, system),
	});
	const [search, setSearch] = useState("");
	const [level, setLevel] = useState<number | null>(null);
	const [open, setOpen] = useState<string | null>(null);
	const term = useDeferredValue(normalizeSpellSearch(search));
	const levels = useMemo(
		() =>
			kind === "spell"
				? [
						...new Set(
							(query.data ?? []).map((entry) => (entry as Spell).level),
						),
					].sort((a, b) => a - b)
				: [],
		[kind, query.data],
	);
	const shown = useMemo(
		() =>
			(query.data ?? []).filter(
				(entry) =>
					(level === null || (entry as Spell).level === level) &&
					(term === "" ||
						(isSpell(entry)
							? spellSearchName(entry)
							: normalizeSpellSearch(entry.name)
						).includes(term)),
			),
		[level, query.data, term],
	);
	if (!character) return null;
	const ordem = system === "ordem";
	const [one, many] =
		kind === "spell"
			? ordem
				? ["ritual", "Rituais"]
				: ["magia", "Magias"]
			: ordem
				? ["poder", "Poderes"]
				: ["talento", "Talentos"];
	const mine = listOf(character, kind);
	const has = (entry: Entry) =>
		mine.some((own) => sameSpell(own as Spell, entry as Spell));

	function toggle(entry: Entry) {
		if (!character) return;
		tap();
		const next = has(entry)
			? mine.filter((own) => !sameSpell(own as Spell, entry as Spell))
			: [...mine, entry];
		void update("character", character, { [listKey[kind]]: next }, true).catch(
			toast.fail,
		);
	}

	return (
		<View style={styles.screen}>
			<ScreenHeader
				onBack={() => nav.goBack()}
				subtitle={
					mine.length > 0
						? `${mine.length} na ficha de ${character.characterName}`
						: character.characterName
				}
				title={many}
			>
				<IconButton
					icon="add"
					label={`Criar ${one}`}
					onPress={() => nav.navigate("Homebrew", { characterId, kind })}
				/>
			</ScreenHeader>
			<View style={styles.search}>
				<SearchField
					onChange={setSearch}
					placeholder={`Buscar ${one}`}
					value={search}
				/>
			</View>
			{levels.length > 1 ? (
				<ScrollView
					contentContainerStyle={styles.chips}
					horizontal
					keyboardShouldPersistTaps="handled"
					showsHorizontalScrollIndicator={false}
					style={styles.chipStrip}
				>
					{levels.map((value) => {
						const on = level === value;
						return (
							<Touchable
								key={value}
								accessibilityState={{ selected: on }}
								haptic
								onPress={() => setLevel(on ? null : value)}
								style={[styles.chip, on && styles.chipOn]}
							>
								<Text style={[styles.chipLabel, on && styles.chipLabelOn]}>
									{value === 0 ? "Truques" : `${value}º`}
								</Text>
							</Touchable>
						);
					})}
				</ScrollView>
			) : null}
			{query.isPending ? (
				<SkeletonRows />
			) : query.isError && !query.data ? (
				<Failure error={query.error} onRetry={() => void query.refetch()} />
			) : (
				<FlatList
					contentContainerStyle={[
						styles.list,
						{ paddingBottom: insets.bottom + 24 },
					]}
					data={shown}
					extraData={[mine, open]}
					initialNumToRender={14}
					keyboardDismissMode="on-drag"
					keyboardShouldPersistTaps="handled"
					keyExtractor={(entry) => entry.id}
					ListEmptyComponent={
						<Empty
							icon={kind === "spell" ? "sparkles-outline" : "ribbon-outline"}
							title="Nada encontrado"
							message="Tente outra palavra, ou escreva a sua no lápis acima."
						/>
					}
					renderItem={({ item: entry }) => {
						const expanded = open === entry.id;
						const on = has(entry);
						const look = isSpell(entry)
							? schoolLook(entry.school)
							: { tint: color.mutedForeground, icon: "ribbon" as const };
						return (
							<View style={styles.entry}>
								<View style={styles.entryTop}>
									<Touchable
										accessibilityState={{ expanded }}
										onPress={() => setOpen(expanded ? null : entry.id)}
										style={styles.entryMain}
									>
										<View
											style={[
												styles.seal,
												{ backgroundColor: fade(look.tint, 0.18) },
											]}
										>
											<Icon name={look.icon} size={19} color={look.tint} />
										</View>
										<View style={styles.entryNames}>
											<Text
												numberOfLines={expanded ? 3 : 1}
												style={text.strong}
											>
												{entry.name}
											</Text>
											<Text numberOfLines={1} style={text.small}>
												{isSpell(entry)
													? [
															entry.level === 0
																? "Truque"
																: `${entry.level}º ${ordem ? "círculo" : "nível"}`,
															entry.school,
															entry.casting_time,
														]
															.filter(Boolean)
															.join(" · ")
													: featLine(entry)}
											</Text>
										</View>
									</Touchable>
									<Touchable
										accessibilityLabel={
											on
												? `Tirar ${entry.name} da ficha`
												: `Pôr ${entry.name} na ficha`
										}
										accessibilityState={{ selected: on }}
										onPress={() => toggle(entry)}
										style={styles.add}
									>
										<Icon
											name={on ? "checkmark-circle" : "add-circle-outline"}
											size={26}
											color={on ? color.primary : color.mutedForeground}
										/>
									</Touchable>
								</View>
								{expanded ? (
									<View style={styles.entryText}>
										<Text style={text.small}>
											{isSpell(entry) ? spellLine(entry) : featLine(entry)}
										</Text>
										<Text style={text.body}>{entry.description}</Text>
									</View>
								) : null}
							</View>
						);
					}}
				/>
			)}
		</View>
	);
}

/** O que é obrigatório vem primeiro, para "Criar" acender sem rolar a tela. */
const homebrew: Record<"spell" | "feat", FieldSpec[]> = {
	spell: [
		{ key: "name", label: "Nome (obrigatório)" },
		{ key: "description", label: "O que faz (obrigatório)", type: "long" },
		{
			key: "level",
			label: "Nível",
			type: "select",
			options: Array.from({ length: 10 }, (_, level) => ({
				value: String(level),
				label: level === 0 ? "Truque" : `${level}º`,
			})),
		},
		{ key: "school", label: "Escola", type: "short" },
		{ key: "casting_time", label: "Tempo", type: "short" },
		{ key: "range", label: "Alcance", type: "short" },
		{ key: "duration", label: "Duração", type: "short" },
		{ key: "components", label: "Componentes" },
	],
	feat: [
		{ key: "name", label: "Nome (obrigatório)" },
		{ key: "description", label: "O que faz (obrigatório)", type: "long" },
		{ key: "category", label: "Categoria", type: "short" },
		{ key: "prerequisites", label: "Pré-requisito", type: "short" },
		{ key: "ability_increase", label: "Aumento de atributo" },
	],
};

/** Em Ordem Paranormal a magia é ritual: tem círculo e elemento, sem truque nem escola. */
const ritual: FieldSpec[] = [
	...homebrew.spell.slice(0, 2),
	{
		key: "level",
		label: "Círculo",
		type: "select",
		options: ["1", "2", "3", "4"].map((value) => ({
			value,
			label: `${value}º`,
		})),
	},
	{
		key: "school",
		label: "Elemento",
		type: "select",
		options: ["Sangue", "Morte", "Conhecimento", "Energia", "Medo"].map(
			(value) => ({ value, label: value }),
		),
	},
	{ key: "casting_time", label: "Execução", type: "short" },
	{ key: "range", label: "Alcance", type: "short" },
	{ key: "duration", label: "Duração", type: "short" },
];

export function HomebrewScreen({
	route,
}: {
	route: RouteProp<StackParams, "Homebrew">;
}) {
	const { characterId, kind } = route.params;
	const nav = useNav();
	const toast = useToast();
	const client = useQueryClient();
	const userId = useUserId();
	const { entity: character } = useEntity("character", characterId);
	const { update } = useSaveEntity();
	const ordem = character?.system === "ordem";
	const isRitual = kind === "spell" && ordem;
	const fields = isRitual
		? ritual
		: ordem
			? homebrew.feat.filter(({ key }) => key !== "ability_increase")
			: homebrew[kind];
	const [typed, setValues] = useState<Values>({});
	const values: Values = {
		level: isRitual ? "1" : "0",
		...(isRitual ? { school: "Sangue" } : null),
		...typed,
	};
	const [busy, setBusy] = useState(false);
	if (!character) return null;
	const read = (key: string) => String(values[key] ?? "").trim();

	async function save() {
		if (!character) return;
		setBusy(true);
		const own = {
			user_id: userId,
			system: character.system,
			is_homebrew: true,
		};
		const filled = Object.fromEntries(
			fields.map(({ key }) => [key, read(key)]),
		);
		const row =
			kind === "spell"
				? { ...filled, ...own, level: Number(read("level")) }
				: { ...filled, ...own, source: "Homebrew" };
		try {
			const { data, error } = await db()
				.from(tables[kind] as "spells")
				.insert(row as never)
				.select()
				.single();
			if (error) throw error;
			await update(
				"character",
				character,
				{ [listKey[kind]]: [...listOf(character, kind), data] },
				true,
			);
			void client.invalidateQueries({ queryKey: ["compendium", kind] });
			nav.goBack();
			toast.show(`${read("name")} entrou na ficha.`);
		} catch (error) {
			toast.fail(error);
			setBusy(false);
		}
	}

	return (
		<FormFrame
			busy={busy}
			canSave={read("name") !== "" && read("description") !== ""}
			dirty={Object.keys(typed).length > 0}
			onClose={() => nav.goBack()}
			onSave={() => void save()}
			onStep={() => {}}
			saveLabel="Criar"
			step="only"
			steps={[]}
			title={
				isRitual
					? "Ritual próprio"
					: kind === "spell"
						? "Magia própria"
						: ordem
							? "Poder próprio"
							: "Talento próprio"
			}
		>
			<Fields
				fields={fields}
				onChange={(key, value) =>
					setValues((before) => ({ ...before, [key]: value }))
				}
				values={values}
			/>
		</FormFrame>
	);
}

const slotLevels = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

/** Quantos espaços a ficha tem, e os números de conjuração. */
export function SlotsScreen({
	route,
}: {
	route: RouteProp<StackParams, "Slots">;
}) {
	const nav = useNav();
	const toast = useToast();
	const { entity: character } = useEntity(
		"character",
		route.params.characterId,
	);
	const { update } = useSaveEntity();
	const [draft, setSlots] = useState<SpellSlotsState | null>(null);
	const [numbers, setNumbers] = useState<Values>({});
	if (!character) return null;
	const slots = draft ?? spellSlotsOf(character);

	function change(level: string, step: number) {
		const entry = slots.slots[level] ?? { total: 0, used: 0 };
		const total = entry.total + step;
		setSlots({
			...slots,
			slots: {
				...slots.slots,
				[level]: { total, used: Math.min(entry.used, total) },
			},
		});
	}
	function changePact(step: number, key: "total" | "level") {
		const pact = slots.pact ?? { level: 1, total: 0, used: 0 };
		const next = { ...pact, [key]: pact[key] + step };
		setSlots({
			...slots,
			pact:
				next.total > 0
					? { ...next, used: Math.min(next.used, next.total) }
					: undefined,
		});
	}

	async function save() {
		if (!character) return;
		try {
			await update("character", character, {
				...numbers,
				...(draft ? { spellSlotsState: normalizeSpellSlots(slots) } : {}),
			});
			nav.goBack();
		} catch (error) {
			toast.fail(error);
		}
	}

	const pact = slots.pact;
	return (
		<FormFrame
			busy={false}
			canSave={draft !== null || Object.keys(numbers).length > 0}
			dirty={draft !== null || Object.keys(numbers).length > 0}
			onClose={() => nav.goBack()}
			onSave={() => void save()}
			onStep={() => {}}
			step="only"
			steps={[]}
			title="Conjuração"
		>
			<View style={styles.numbers}>
				<TextField
					half
					label="Atributo"
					onChange={(value) =>
						setNumbers((before) => ({ ...before, spellAbility: value }))
					}
					placeholder="INT, SAB ou CAR"
					value={String(numbers.spellAbility ?? character.spellAbility ?? "")}
				/>
				<NumberField
					label="CD de magia"
					onChange={(value) =>
						setNumbers((before) => ({ ...before, spellSaveDc: value }))
					}
					value={Number(numbers.spellSaveDc ?? character.spellSaveDc) || 0}
				/>
				<NumberField
					label="Ataque mágico"
					onChange={(value) =>
						setNumbers((before) => ({ ...before, spellAttackBonus: value }))
					}
					value={
						Number(numbers.spellAttackBonus ?? character.spellAttackBonus) || 0
					}
				/>
			</View>
			<Text style={text.heading}>Espaços de magia</Text>
			<View style={styles.slotGrid}>
				{slotLevels.map((level) => {
					const total = slots.slots[level]?.total ?? 0;
					return (
						<View key={level} style={styles.slot}>
							<Text style={[text.label, total > 0 && styles.slotOn]}>
								{level}º nível
							</Text>
							<View style={styles.slotLine}>
								<IconButton
									disabled={total === 0}
									icon="remove"
									label={`Menos um espaço de ${level}º nível`}
									onPress={() => {
										tap();
										change(level, -1);
									}}
								/>
								<Text style={[text.number, total === 0 && styles.slotOff]}>
									{total}
								</Text>
								<IconButton
									disabled={total >= 20}
									icon="add"
									label={`Mais um espaço de ${level}º nível`}
									onPress={() => {
										tap();
										change(level, 1);
									}}
								/>
							</View>
						</View>
					);
				})}
			</View>
			<View>
				<Stepper
					label="Espaços de Pacto (bruxo)"
					onMinus={pact ? () => changePact(-1, "total") : undefined}
					onPlus={() => changePact(1, "total")}
					value={String(pact?.total ?? 0)}
				/>
				{pact ? (
					<Stepper
						label="Nível do Pacto"
						onMinus={pact.level > 1 ? () => changePact(-1, "level") : undefined}
						onPlus={pact.level < 9 ? () => changePact(1, "level") : undefined}
						value={`${pact.level}º`}
					/>
				) : null}
			</View>
			<Button
				icon="book-outline"
				label="Escolher magias"
				onPress={() =>
					nav.replace("Compendium", {
						characterId: character.id,
						kind: "spell",
					})
				}
				variant="soft"
			/>
		</FormFrame>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: color.background },
	search: { paddingHorizontal: gutter, paddingBottom: 8 },
	chipStrip: { flexGrow: 0, flexShrink: 0 },
	chips: { gap: 8, paddingHorizontal: gutter, paddingBottom: 8 },
	chip: {
		minHeight: 44,
		minWidth: 48,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 13,
		borderRadius: radius.pill,
		backgroundColor: color.elevated,
	},
	chipOn: { backgroundColor: color.primaryStrong },
	chipLabel: {
		color: color.mutedForeground,
		fontFamily: font.medium,
		fontSize: 14,
	},
	chipLabelOn: { color: color.onPrimary },
	list: { flexGrow: 1, paddingHorizontal: gutter },
	entry: {
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	seal: {
		width: 40,
		height: 40,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: 20,
	},
	entryNames: { flex: 1, minWidth: 0 },
	entryTop: { flexDirection: "row", alignItems: "center", gap: 8 },
	entryMain: {
		flex: 1,
		minWidth: 0,
		minHeight: 64,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 10,
	},
	entryText: { gap: 8, paddingBottom: 14 },
	add: {
		width: 48,
		marginRight: -11,
		height: 48,
		alignItems: "center",
		justifyContent: "center",
	},
	numbers: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
	slotGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	slot: {
		flexBasis: "30%",
		flexGrow: 1,
		alignItems: "center",
		paddingTop: 10,
		borderRadius: radius.md,
		backgroundColor: color.card,
	},
	slotOn: { color: color.primary },
	slotOff: { color: color.mutedForeground },
	slotLine: {
		width: "100%",
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
	},
});
