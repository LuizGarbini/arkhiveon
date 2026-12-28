import type { RouteProp } from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, {
	FadeInDown,
	LinearTransition,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { PartyLootItem } from "@/lib/store/types";
import { useCampaign } from "../campaign";
import { useEntities, useSaveEntity } from "../data";
import type { FieldSpec } from "../entities";
import { Choices, Fields, FormFrame, TextField, type Values } from "../fields";
import {
	deliverLoot,
	type GroupQuest,
	useGroupRecords,
	useLiveGroupRecords,
} from "../group-records";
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
	Section,
	Segments,
	SheetFrame,
	SkeletonRows,
	Stepper,
	Touchable,
	tap,
	useToast,
} from "../ui";
import { fade, itemArt, locationArt } from "../world-art";

const onlyHere = "Fica salvo só neste aparelho: a mesa não vê.";

export function QuestsScreen() {
	const nav = useNav();
	const insets = useSafeAreaInsets();
	const quests = useGroupRecords("quests");
	const loot = useGroupRecords("loot");
	const toast = useToast();
	useLiveGroupRecords();
	const [tab, setTab] = useState<"quests" | "loot">("quests");
	const [sharing, setSharing] = useState(false);
	const shown = tab === "quests" ? quests : loot;
	const active = quests.items.filter((quest) => quest.status === "active");
	const closed = quests.items.filter((quest) => quest.status !== "active");
	const free = loot.items.filter((item) => !item.isClaimed);
	const given = loot.items.filter((item) => item.isClaimed);
	const add = () =>
		tab === "quests" ? nav.navigate("QuestForm", {}) : nav.navigate("Loot", {});

	const toggle = (quest: GroupQuest) => {
		tap();
		void quests
			.update(quest, {
				status: quest.status === "active" ? "completed" : "active",
			})
			.catch(toast.fail);
	};
	async function share() {
		setSharing(true);
		try {
			await quests.share();
			await loot.share();
			toast.show("O grupo já vê estas anotações.");
		} catch (error) {
			toast.fail(error);
		} finally {
			setSharing(false);
		}
	}

	const line = (quest: GroupQuest) => (
		<Animated.View
			key={quest.id}
			entering={FadeInDown.duration(220)}
			layout={LinearTransition.springify().damping(24)}
		>
			<QuestCard
				onOpen={() => nav.navigate("QuestForm", { id: quest.id })}
				onToggle={quests.canEdit(quest.id) ? () => toggle(quest) : undefined}
				mine={quests.isLocal(quest.id)}
				quest={quest}
			/>
		</Animated.View>
	);
	const spoil = (item: PartyLootItem) => (
		<Animated.View
			key={item.id}
			entering={FadeInDown.duration(220)}
			layout={LinearTransition.springify().damping(24)}
			style={styles.slot}
		>
			<LootCard
				item={item}
				onPress={() => nav.navigate("Loot", { id: item.id })}
			/>
		</Animated.View>
	);

	const unshared = quests.local.length + loot.local.length;

	return (
		<View style={styles.screen}>
			<ScreenHeader onBack={() => nav.goBack()} title="Missões e espólio">
				<IconButton
					icon="add"
					label={tab === "quests" ? "Nova missão" : "Novo espólio"}
					onPress={add}
					tint={color.primary}
				/>
			</ScreenHeader>
			<View style={styles.tools}>
				<Segments
					onChange={setTab}
					options={[
						{ value: "quests", label: `Missões · ${active.length}` },
						{ value: "loot", label: `Espólio · ${free.length}` },
					]}
					value={tab}
				/>
			</View>
			{shown.isPending ? (
				<SkeletonRows count={4} />
			) : shown.isError && shown.items.length === 0 ? (
				<Failure error={shown.error} onRetry={() => void shown.refetch()} />
			) : shown.items.length === 0 ? (
				<Empty
					icon={tab === "quests" ? "RpgQuest" : "RpgChest"}
					mascot
					title={tab === "quests" ? "Nenhuma missão" : "Nada para dividir"}
					message={`${
						tab === "quests"
							? "Anote os objetivos do grupo e marque quando concluir."
							: "Anote o que o grupo achou e entregue a um personagem."
					} ${shown.shares ? "O grupo todo vê." : onlyHere}`}
					action={tab === "quests" ? "Nova missão" : "Adicionar"}
					onAction={add}
				/>
			) : (
				<ScrollView
					contentContainerStyle={[
						styles.content,
						{ paddingBottom: insets.bottom + 24 },
					]}
				>
					{tab === "quests" ? (
						<>
							<View style={styles.stack}>{active.map(line)}</View>
							{closed.length > 0 ? (
								<Section title="Encerradas">
									<View style={styles.stack}>{closed.map(line)}</View>
								</Section>
							) : null}
						</>
					) : (
						<>
							<View style={styles.grid}>{free.map(spoil)}</View>
							{given.length > 0 ? (
								<Section title="Entregue">
									<View style={styles.grid}>{given.map(spoil)}</View>
								</Section>
							) : null}
						</>
					)}
					{quests.shares && loot.shares && unshared > 0 ? (
						<Button
							busy={sharing}
							icon="cloud-upload-outline"
							label={`Mostrar ao grupo ${unshared === 1 ? "1 anotação" : `${unshared} anotações`} deste aparelho`}
							onPress={() => void share()}
							variant="soft"
						/>
					) : shown.local.length > 0 ? (
						<Text style={[text.small, styles.note]}>
							{shown.items.length > shown.local.length
								? "O que você anotou fica só neste aparelho."
								: onlyHere}
						</Text>
					) : null}
				</ScrollView>
			)}
		</View>
	);
}

/** Missão: o cenário é o lugar onde ela acontece. */
function QuestCard({
	quest,
	mine = false,
	onOpen,
	onToggle,
}: {
	/** Anotação deste aparelho, que a mesa não vê. */
	mine?: boolean;
	quest: GroupQuest;
	onOpen?: () => void;
	/** Ausente quando só o mestre pode mudar. */
	onToggle?: () => void;
}) {
	const open = quest.status === "active";
	const done = quest.status === "completed";
	const main = quest.category === "main";
	const tint = main ? color.warning : color.info;
	const where = [quest.locationName, quest.giverNpcName]
		.filter(Boolean)
		.join(" · ");
	return (
		<View style={[styles.quest, !open && styles.questClosed]}>
			{open ? (
				<>
					<Image
						accessible={false}
						contentFit="cover"
						source={locationArt({
							name: quest.locationName || quest.title,
							type: quest.locationName,
						})}
						style={styles.questArt}
					/>
					<LinearGradient
						colors={[color.card, "hsla(252, 18%, 9%, 0.4)"]}
						end={{ x: 1, y: 0 }}
						start={{ x: 0.4, y: 0 }}
						style={StyleSheet.absoluteFill}
					/>
				</>
			) : null}
			{onToggle ? (
				<IconButton
					icon={
						open
							? "ellipse-outline"
							: done
								? "checkmark-circle"
								: "close-circle"
					}
					label={
						open ? `Concluir ${quest.title}` : `Reabrir missão ${quest.title}`
					}
					onPress={onToggle}
					tint={open ? tint : done ? color.success : color.destructive}
				/>
			) : (
				<View style={styles.mark}>
					<Icon
						color={open ? tint : done ? color.success : color.destructive}
						name={
							open ? "RpgQuest" : done ? "checkmark-circle" : "close-circle"
						}
						size={22}
					/>
				</View>
			)}
			<Touchable
				disabled={!onOpen}
				onPress={() => onOpen?.()}
				style={[styles.questMain, !onOpen && styles.reading]}
			>
				{open ? (
					<Text
						maxFontSizeMultiplier={1.2}
						style={[styles.overline, { color: tint }]}
					>
						{main ? "Principal" : "Secundária"}
						{quest.visibility === "master_secret" ? " · Segredo" : ""}
						{mine ? " · Só você vê" : ""}
					</Text>
				) : null}
				<Text
					maxFontSizeMultiplier={1.2}
					numberOfLines={open ? 2 : 1}
					style={open ? styles.questTitle : [text.strong, styles.closed]}
				>
					{quest.title}
				</Text>
				{open && where ? (
					<Text numberOfLines={1} style={styles.onArt}>
						{where}
					</Text>
				) : null}
				{open && quest.reward ? (
					<View style={styles.reward}>
						<Icon name="RpgChest" size={14} color={color.warning} />
						<Text
							maxFontSizeMultiplier={1.2}
							numberOfLines={1}
							style={styles.rewardText}
						>
							{quest.reward}
						</Text>
					</View>
				) : null}
			</Touchable>
		</View>
	);
}

function LootCard({
	item,
	onPress,
}: {
	item: PartyLootItem;
	onPress: () => void;
}) {
	const given = item.isClaimed;
	const tint = given ? color.mutedForeground : color.warning;
	const note = given ? `Com ${item.claimedByCharacterName}` : item.description;
	return (
		<Touchable
			accessibilityLabel={[`${item.quantity} ${item.name}`, note]
				.filter(Boolean)
				.join(", ")}
			onPress={onPress}
			style={[styles.loot, { borderColor: fade(tint, 0.3) }]}
		>
			<LinearGradient
				colors={[fade(tint, 0.26), fade(tint, 0.02)]}
				style={StyleSheet.absoluteFill}
			/>
			<Image
				accessible={false}
				contentFit="contain"
				source={itemArt(item)}
				style={[styles.lootArt, given && styles.lootGiven]}
			/>
			<View style={styles.amount}>
				<Text
					allowFontScaling={false}
					style={[styles.amountText, { color: tint }]}
				>
					{item.quantity}×
				</Text>
			</View>
			<Text numberOfLines={2} style={text.strong}>
				{item.name}
			</Text>
			{note ? (
				<Text numberOfLines={1} style={text.small}>
					{note}
				</Text>
			) : null}
		</Touchable>
	);
}

const questFields: FieldSpec[] = [
	{ key: "title", label: "Missão" },
	{
		key: "category",
		label: "Tipo",
		type: "select",
		options: [
			{ value: "main", label: "Principal" },
			{ value: "side", label: "Secundária" },
		],
	},
	{ key: "giverNpcName", label: "Quem pediu", type: "short" },
	{ key: "locationName", label: "Onde", type: "short" },
	{ key: "reward", label: "Recompensa" },
	{ key: "description", label: "Objetivo", type: "long" },
	{ key: "notes", label: "Anotações", type: "long" },
];
const statusField: FieldSpec = {
	key: "status",
	label: "Situação",
	type: "select",
	options: [
		{ value: "active", label: "Em andamento" },
		{ value: "completed", label: "Concluída" },
		{ value: "failed", label: "Fracassou" },
	],
};

export function QuestFormScreen({
	route,
}: {
	route: RouteProp<StackParams, "QuestForm">;
}) {
	const nav = useNav();
	const toast = useToast();
	const records = useGroupRecords("quests");
	const { items, create, update, remove } = records;
	const [busy, setBusy] = useState(false);
	const current = items.find((quest) => quest.id === route.params.id);
	const [patch, setPatch] = useState<Values>({});
	const values: GroupQuest = {
		id: "",
		createdAt: 0,
		title: "",
		description: "",
		status: "active",
		category: "main",
		...current,
		...patch,
	};
	const dirty = Object.keys(patch).length > 0;
	async function run(work: Promise<void>) {
		setBusy(true);
		try {
			await work;
			nav.goBack();
		} catch (error) {
			toast.fail(error);
			setBusy(false);
		}
	}
	if (current && !records.canEdit(current.id))
		return <QuestReading onClose={() => nav.goBack()} quest={current} />;
	return (
		<FormFrame
			art={locationArt({
				name: values.locationName || values.title,
				type: values.locationName,
			})}
			tint={values.category === "main" ? color.warning : color.info}
			busy={busy}
			canSave={values.title.trim() !== "" && dirty}
			dirty={dirty}
			onClose={() => nav.goBack()}
			onSave={() =>
				void run(
					current
						? update(current, patch as Partial<GroupQuest>)
						: create({
								...values,
								id: crypto.randomUUID(),
								createdAt: Date.now(),
							}),
				)
			}
			onStep={() => {}}
			step="only"
			steps={[]}
			title={current ? "Editar missão" : "Nova missão"}
		>
			<Fields
				fields={current ? [statusField, ...questFields] : questFields}
				onChange={(key, value) =>
					setPatch((before) => ({ ...before, [key]: value }))
				}
				values={values as unknown as Values}
			/>
			{current ? (
				<Button
					icon="trash-outline"
					label="Excluir missão"
					onPress={() =>
						Alert.alert(`Excluir ${current.title}?`, undefined, [
							{ text: "Cancelar", style: "cancel" },
							{
								text: "Excluir",
								style: "destructive",
								onPress: () => void run(remove(current)),
							},
						])
					}
					variant="quietDanger"
				/>
			) : null}
		</FormFrame>
	);
}

/** A missão vista por quem joga: só o mestre muda o que está na mesa. */
function QuestReading({
	quest,
	onClose,
}: {
	quest: GroupQuest;
	onClose: () => void;
}) {
	const insets = useSafeAreaInsets();
	const facts = [
		["Objetivo", quest.description],
		["Anotações", quest.notes],
	].filter((fact) => fact[1]?.trim());
	return (
		<View style={styles.screen}>
			<ScreenHeader onBack={onClose} title="Missão" />
			<ScrollView
				contentContainerStyle={[
					styles.content,
					{ paddingBottom: insets.bottom + 24 },
				]}
			>
				<QuestCard quest={quest} />
				{facts.map(([label, value]) => (
					<View key={label} style={styles.fact}>
						<Text style={text.small}>{label}</Text>
						<Text selectable style={text.body}>
							{value}
						</Text>
					</View>
				))}
			</ScrollView>
		</View>
	);
}

export function LootScreen({
	route,
}: {
	route: RouteProp<StackParams, "Loot">;
}) {
	const nav = useNav();
	const toast = useToast();
	const records = useGroupRecords("loot");
	const { items, isLocal } = records;
	const client = useQueryClient();
	const [busy, setBusy] = useState(false);
	const { update: updateSheet } = useSaveEntity();
	const { active, isStaff } = useCampaign();
	const userId = useUserId();
	// Quem joga só recebe pela própria ficha.
	const characters = useEntities("character").items.filter(
		(character) => isStaff || character.createdBy === userId,
	);
	const current = items.find((item) => item.id === route.params.id);
	const [patch, setPatch] = useState<Partial<PartyLootItem>>({});
	const [heirId, setHeirId] = useState("");
	const heir = characters.find((character) => character.id === heirId);
	const value: PartyLootItem = {
		id: current?.id ?? "",
		createdAt: current?.createdAt ?? Date.now(),
		name: "",
		quantity: 1,
		...current,
		...patch,
	};

	const mayEdit = !current || records.canEdit(current.id);

	async function run(work: () => Promise<void>, done?: string) {
		setBusy(true);
		try {
			await work();
			nav.goBack();
			if (done) toast.show(done);
		} catch (error) {
			toast.fail(error);
			setBusy(false);
		}
	}

	async function save() {
		const name = value.name.trim();
		if (!current)
			await records.create({ ...value, id: crypto.randomUUID(), name });
		else if (Object.keys(patch).length > 0)
			await records.update(current, { ...patch, name });
	}

	async function give() {
		if (!current || !heir) return;
		await save();
		if (!isLocal(current.id)) {
			if (!active) return;
			try {
				await deliverLoot(active.id, value, heir.id);
			} finally {
				// Mesmo recusada, a entrega mostra que esta lista está velha.
				void client.invalidateQueries({ queryKey: ["group", "loot"] });
				void client.invalidateQueries({ queryKey: ["entities", "character"] });
			}
			return;
		}
		const entry = `${value.quantity}x ${value.name.trim()}${value.description ? ` (${value.description})` : ""}`;
		await updateSheet("character", heir, {
			equipment: [heir.equipment, entry].filter(Boolean).join("\n"),
		});
		await records.update(current, {
			isClaimed: true,
			claimedByCharacterId: heir.id,
			claimedByCharacterName: heir.characterName,
		});
	}

	return (
		<SheetFrame
			action={
				current && mayEdit ? (
					<IconButton
						disabled={busy}
						icon="trash-outline"
						label="Excluir"
						onPress={() =>
							Alert.alert(`Excluir ${current.name}?`, undefined, [
								{ text: "Cancelar", style: "cancel" },
								{
									text: "Excluir",
									style: "destructive",
									onPress: () => void run(() => records.remove(current)),
								},
							])
						}
						tint={color.destructive}
					/>
				) : null
			}
			title={current ? current.name : "O que o grupo achou"}
		>
			{value.isClaimed ? (
				<Text style={text.body}>
					{value.quantity}× entregue a {value.claimedByCharacterName}.
				</Text>
			) : (
				<>
					{mayEdit ? (
						<>
							<TextField
								autoFocus={!current}
								label="Nome"
								onChange={(name) => setPatch({ ...patch, name })}
								value={value.name}
							/>
							<TextField
								label="Detalhe"
								onChange={(description) => setPatch({ ...patch, description })}
								value={value.description ?? ""}
							/>
							<Stepper
								label="Quantidade"
								onMinus={
									value.quantity > 1
										? () => setPatch({ ...patch, quantity: value.quantity - 1 })
										: undefined
								}
								onPlus={() =>
									setPatch({ ...patch, quantity: value.quantity + 1 })
								}
								value={String(value.quantity)}
							/>
						</>
					) : (
						<Text style={text.body}>
							{[`${value.quantity}×`, value.description]
								.filter(Boolean)
								.join(" · ")}
						</Text>
					)}
					{current && characters.length > 0 ? (
						<Choices
							label="Entregar a"
							onChange={(id) => setHeirId(id === heirId ? "" : id)}
							options={characters.map((character) => ({
								value: character.id,
								label: character.characterName || "Sem nome",
							}))}
							value={heirId}
						/>
					) : null}
					<Button
						busy={busy}
						disabled={value.name.trim() === "" || (!heir && !mayEdit)}
						label={
							heir
								? `Entregar a ${heir.characterName}`
								: mayEdit
									? "Salvar"
									: "Escolha quem recebe"
						}
						onPress={() =>
							void (heir
								? run(
										give,
										`${value.name.trim()} foi para ${heir.characterName}.`,
									)
								: run(save))
						}
					/>
				</>
			)}
		</SheetFrame>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: color.background },
	tools: { paddingHorizontal: gutter, paddingBottom: 8 },
	content: { flexGrow: 1, gap: 20, paddingHorizontal: gutter },
	stack: { gap: 10 },
	fact: { gap: 4 },
	mark: {
		width: 44,
		height: 44,
		alignItems: "center",
		justifyContent: "center",
	},
	// Só leitura não é "desligado": o texto fica inteiro.
	reading: { opacity: 1 },
	quest: {
		minHeight: 112,
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		paddingLeft: 6,
		overflow: "hidden",
		borderRadius: radius.lg,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: color.border,
		backgroundColor: color.card,
	},
	questClosed: { minHeight: 56 },
	questArt: { position: "absolute", right: 0, top: 0, bottom: 0, width: "60%" },
	questMain: {
		flex: 1,
		minWidth: 0,
		minHeight: 54,
		justifyContent: "center",
		gap: 3,
		paddingVertical: 12,
		paddingRight: 14,
	},
	overline: { fontFamily: font.semibold, fontSize: 12, lineHeight: 17 },
	questTitle: {
		color: color.foreground,
		fontFamily: font.display,
		fontSize: 17,
		lineHeight: 23,
	},
	onArt: {
		color: "hsl(250, 25%, 84%)",
		fontFamily: font.regular,
		fontSize: 13,
		lineHeight: 18,
	},
	reward: {
		alignSelf: "flex-start",
		maxWidth: "100%",
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		marginTop: 4,
		paddingHorizontal: 10,
		paddingVertical: 5,
		borderRadius: radius.pill,
		backgroundColor: "hsla(253, 25%, 6%, 0.75)",
	},
	rewardText: {
		flexShrink: 1,
		color: color.foreground,
		fontFamily: font.medium,
		fontSize: 12,
	},
	closed: {
		color: color.mutedForeground,
		textDecorationLine: "line-through",
	},
	grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
	slot: { width: "48.4%" },
	loot: {
		flex: 1,
		gap: 2,
		padding: 12,
		overflow: "hidden",
		borderRadius: radius.lg,
		borderWidth: 1,
		backgroundColor: color.card,
	},
	lootGiven: { opacity: 0.55 },
	lootArt: { width: 88, height: 88, alignSelf: "center", marginBottom: 6 },
	amount: {
		position: "absolute",
		top: 10,
		right: 10,
		minWidth: 34,
		paddingHorizontal: 8,
		paddingVertical: 3,
		alignItems: "center",
		borderRadius: radius.pill,
		backgroundColor: "hsla(253, 25%, 6%, 0.75)",
	},
	amountText: { fontFamily: font.bold, fontSize: 14 },
	note: { textAlign: "center" },
});
