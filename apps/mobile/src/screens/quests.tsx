import Ionicons from "@expo/vector-icons/Ionicons";
import type { RouteProp } from "@react-navigation/native";
import { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { PartyLootItem } from "@/lib/store/types";
import { useCanEdit, useEntities, useSaveEntity } from "../data";
import type { FieldSpec } from "../entities";
import { Choices, Fields, FormFrame, TextField, type Values } from "../fields";
import { type StackParams, useNav } from "../navigation";
import { type LocalQuest, useOnDevice } from "../on-device";
import { color, font, gutter, radius, text } from "../theme";
import {
	Button,
	Empty,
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

const local = "Fica salvo só neste aparelho: a mesa ainda não vê.";

export function QuestsScreen() {
	const nav = useNav();
	const insets = useSafeAreaInsets();
	const quests = useOnDevice("quests");
	const loot = useOnDevice("loot");
	const [tab, setTab] = useState<"quests" | "loot">("quests");
	const active = quests.items.filter((quest) => quest.status === "active");
	const closed = quests.items.filter((quest) => quest.status !== "active");
	const free = loot.items.filter((item) => !item.isClaimed);
	const given = loot.items.filter((item) => item.isClaimed);
	const add = () =>
		tab === "quests" ? nav.navigate("QuestForm", {}) : nav.navigate("Loot", {});

	const toggle = (quest: LocalQuest) => {
		tap();
		void quests.save({
			...quest,
			status: quest.status === "active" ? "completed" : "active",
		});
	};

	const line = (quest: LocalQuest) => {
		const open = quest.status === "active";
		return (
			<Animated.View
				key={quest.id}
				entering={FadeIn}
				layout={LinearTransition.springify().damping(24)}
				style={styles.row}
			>
				<IconButton
					icon={
						open
							? "ellipse-outline"
							: quest.status === "completed"
								? "checkmark-circle"
								: "close-circle"
					}
					label={
						open ? `Concluir ${quest.title}` : `Reabrir missão ${quest.title}`
					}
					onPress={() => toggle(quest)}
					tint={
						open
							? color.mutedForeground
							: quest.status === "completed"
								? color.success
								: color.destructive
					}
				/>
				<Touchable
					onPress={() => nav.navigate("QuestForm", { id: quest.id })}
					style={styles.rowMain}
				>
					<Text
						numberOfLines={1}
						style={[text.strong, open ? null : styles.closed]}
					>
						{quest.title}
					</Text>
					<Text numberOfLines={1} style={text.small}>
						{[
							quest.category === "main" ? "Principal" : "Secundária",
							quest.locationName,
							quest.reward,
						]
							.filter(Boolean)
							.join(" · ")}
					</Text>
				</Touchable>
			</Animated.View>
		);
	};

	const spoil = (item: PartyLootItem) => (
		<Animated.View
			key={item.id}
			entering={FadeIn}
			layout={LinearTransition.springify().damping(24)}
		>
			<Touchable
				onPress={() => nav.navigate("Loot", { id: item.id })}
				style={styles.row}
			>
				<View style={styles.amount}>
					<Text allowFontScaling={false} style={styles.amountText}>
						{item.quantity}×
					</Text>
				</View>
				<View style={styles.rowMain}>
					<Text numberOfLines={1} style={text.strong}>
						{item.name}
					</Text>
					{item.isClaimed || item.description ? (
						<Text numberOfLines={1} style={text.small}>
							{item.isClaimed
								? `Com ${item.claimedByCharacterName}`
								: item.description}
						</Text>
					) : null}
				</View>
				<Ionicons
					name="chevron-forward"
					size={17}
					color={color.mutedForeground}
				/>
			</Touchable>
		</Animated.View>
	);

	const pending = tab === "quests" ? quests.isPending : loot.isPending;
	const empty =
		tab === "quests" ? quests.items.length === 0 : loot.items.length === 0;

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
			{pending ? (
				<SkeletonRows count={4} />
			) : empty ? (
				<Empty
					icon={tab === "quests" ? "compass-outline" : "gift-outline"}
					title={tab === "quests" ? "Nenhuma missão" : "Nada para dividir"}
					message={`${
						tab === "quests"
							? "Anote os objetivos do grupo e marque quando concluir."
							: "Anote o que o grupo achou e entregue a um personagem."
					} ${local}`}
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
							<View>{active.map(line)}</View>
							{closed.length > 0 ? (
								<Section title="Encerradas">
									<View>{closed.map(line)}</View>
								</Section>
							) : null}
						</>
					) : (
						<>
							<View>{free.map(spoil)}</View>
							{given.length > 0 ? (
								<Section title="Entregue">
									<View>{given.map(spoil)}</View>
								</Section>
							) : null}
						</>
					)}
					<Text style={[text.small, styles.note]}>{local}</Text>
				</ScrollView>
			)}
		</View>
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
	const { items, save, remove } = useOnDevice("quests");
	const current = items.find((quest) => quest.id === route.params.id);
	const [patch, setPatch] = useState<Values>({});
	const values: LocalQuest = {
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
	return (
		<FormFrame
			busy={false}
			canSave={values.title.trim() !== "" && dirty}
			dirty={dirty}
			onClose={() => nav.goBack()}
			onSave={() =>
				void save({
					...values,
					id: current?.id ?? crypto.randomUUID(),
					createdAt: current?.createdAt ?? Date.now(),
				}).then(() => nav.goBack(), toast.fail)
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
								onPress: () =>
									void remove(current.id).then(() => nav.goBack(), toast.fail),
							},
						])
					}
					variant="quietDanger"
				/>
			) : null}
		</FormFrame>
	);
}

export function LootScreen({
	route,
}: {
	route: RouteProp<StackParams, "Loot">;
}) {
	const nav = useNav();
	const toast = useToast();
	const { items, save, remove } = useOnDevice("loot");
	const { update } = useSaveEntity();
	const characters = useEntities("character").items;
	const current = items.find((item) => item.id === route.params.id);
	const [patch, setPatch] = useState<Partial<PartyLootItem>>({});
	const [heirId, setHeirId] = useState("");
	const heir = characters.find((character) => character.id === heirId);
	const canGive = useCanEdit("character", heir);
	const value: PartyLootItem = {
		id: current?.id ?? "",
		createdAt: current?.createdAt ?? Date.now(),
		name: "",
		quantity: 1,
		...current,
		...patch,
	};

	async function finish() {
		const next = {
			...value,
			id: current?.id ?? crypto.randomUUID(),
			name: value.name.trim(),
		};
		try {
			if (heir) {
				const entry = `${next.quantity}x ${next.name}${next.description ? ` (${next.description})` : ""}`;
				await update("character", heir, {
					equipment: [heir.equipment, entry].filter(Boolean).join("\n"),
				});
				next.isClaimed = true;
				next.claimedByCharacterId = heir.id;
				next.claimedByCharacterName = heir.characterName;
			}
			await save(next);
			nav.goBack();
			if (heir) toast.show(`${next.name} foi para ${heir.characterName}.`);
		} catch (error) {
			toast.fail(error);
		}
	}

	return (
		<SheetFrame
			action={
				current ? (
					<IconButton
						icon="trash-outline"
						label="Excluir"
						onPress={() =>
							void remove(current.id).then(() => nav.goBack(), toast.fail)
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
						onPlus={() => setPatch({ ...patch, quantity: value.quantity + 1 })}
						value={String(value.quantity)}
					/>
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
					{heir && !canGive ? (
						<Text style={text.small}>
							Só o mestre ou quem criou a ficha pode receber por ela.
						</Text>
					) : null}
					<Button
						disabled={value.name.trim() === "" || (heir && !canGive)}
						label={heir ? `Entregar a ${heir.characterName}` : "Salvar"}
						onPress={() => void finish()}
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
	row: {
		minHeight: 62,
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	rowMain: {
		flex: 1,
		minWidth: 0,
		minHeight: 60,
		justifyContent: "center",
		gap: 2,
	},
	closed: {
		color: color.mutedForeground,
		textDecorationLine: "line-through",
	},
	amount: {
		minWidth: 44,
		height: 44,
		marginRight: 6,
		paddingHorizontal: 6,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: radius.md,
		backgroundColor: color.warningMuted,
	},
	amountText: { color: color.warning, fontFamily: font.bold, fontSize: 16 },
	note: { textAlign: "center" },
});
