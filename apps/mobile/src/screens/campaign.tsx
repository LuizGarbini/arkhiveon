import Ionicons from "@expo/vector-icons/Ionicons";
import type { RouteProp } from "@react-navigation/native";
import { Image, type ImageSource } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { Alert, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RPG_SYSTEMS, type RpgSystem } from "@/lib/store/types";
import { webOrigin } from "../backend";
import { useCampaign } from "../campaign";
import {
	campaignIdFrom,
	roleNames,
	useActivity,
	useCampaignActions,
	useOwnedWorlds,
	usePendingInvites,
} from "../campaign-data";
import { systemName } from "../character";
import { useEntities, useMembers } from "../data";
import type { Kind } from "../entities";
import { Choices, FormFrame, TextField } from "../fields";
import { type StackParams, useNav } from "../navigation";
import { CharacterAvatar } from "../portraits";
import { useUserId } from "../session";
import { taglines } from "../taglines";
import { color, font, gutter, radius, text } from "../theme";
import {
	Avatar,
	Button,
	IconButton,
	ScreenHeader,
	Section,
	SheetFrame,
	SkeletonRows,
	Touchable,
	tap,
	useToast,
} from "../ui";
import { bannerTint, systemArt } from "../world-art";

// ── Trocar de campanha ───────────────────────────────────────────────

export function CampaignsScreen() {
	const nav = useNav();
	const { campaigns, active, select } = useCampaign();
	return (
		<ScrollView contentContainerStyle={styles.sheet} style={styles.sheetScreen}>
			<Text
				accessibilityRole="header"
				style={[text.heading, styles.sheetTitle]}
			>
				Suas campanhas
			</Text>
			{campaigns.map((campaign) => {
				const selected = campaign.id === active?.id;
				return (
					<View key={campaign.id}>
						<Touchable
							accessibilityLabel={campaign.name}
							accessibilityState={{ selected }}
							onPress={() => {
								tap();
								select(campaign.id);
								nav.goBack();
							}}
							style={[styles.campaign, selected && styles.campaignOn]}
						>
							<Scene art={systemArt(campaign.system)} />
							<View style={styles.flex}>
								<Text
									maxFontSizeMultiplier={1.2}
									numberOfLines={2}
									style={styles.campaignName}
								>
									{campaign.name}
								</Text>
								<Text numberOfLines={1} style={styles.onArt}>
									{roleNames[campaign.myRole ?? "viewer"]} ·{" "}
									{systemName(campaign.system)}
								</Text>
							</View>
						</Touchable>
						{selected ? (
							<View style={styles.gear}>
								<IconButton
									filled
									icon="settings-outline"
									label={`Gerenciar ${campaign.name}`}
									onPress={() => {
										nav.goBack();
										nav.navigate("Campaign");
									}}
								/>
							</View>
						) : null}
					</View>
				);
			})}
			<View style={styles.pair}>
				<Button
					icon="link-outline"
					label="Tenho um link"
					onPress={() => nav.replace("JoinCampaign")}
					style={styles.flex}
					variant="ghost"
				/>
				<Button
					icon="add"
					label="Nova"
					onPress={() => {
						nav.goBack();
						nav.navigate("CampaignForm");
					}}
					style={styles.flex}
					variant="soft"
				/>
			</View>
		</ScrollView>
	);
}

/** Cena do sistema, escura do lado em que o texto fica. */
function Scene({ art }: { art: ImageSource }) {
	return (
		<>
			<Image
				accessible={false}
				contentFit="cover"
				source={art}
				style={StyleSheet.absoluteFill}
				transition={150}
			/>
			<LinearGradient
				colors={["hsla(253, 25%, 5%, 0.9)", "hsla(253, 25%, 5%, 0.3)"]}
				end={{ x: 1, y: 0 }}
				start={{ x: 0.25, y: 0 }}
				style={StyleSheet.absoluteFill}
			/>
		</>
	);
}

export function JoinCampaignScreen() {
	const nav = useNav();
	const toast = useToast();
	const { join } = useCampaignActions();
	const [link, setLink] = useState("");
	const [busy, setBusy] = useState(false);

	async function enter() {
		setBusy(true);
		try {
			const name = await join(link);
			nav.popTo("Tabs", { screen: "Painel" });
			toast.show(`Você entrou em ${name}.`);
		} catch (error) {
			toast.fail(error);
			setBusy(false);
		}
	}

	return (
		<SheetFrame title="Entrar com um link">
			<TextField
				autoCapitalize="none"
				autoCorrect={false}
				autoFocus
				keyboardType="url"
				label="Link que o mestre mandou"
				onChange={setLink}
				onSubmitEditing={() => {
					if (campaignIdFrom(link)) void enter();
				}}
				placeholder={`${webOrigin.replace(/^https?:\/\//, "")}/join/…`}
				returnKeyType="go"
				value={link}
			/>
			<Text style={text.small}>
				O mestre precisa ter convidado o e-mail desta conta.
			</Text>
			<Button
				busy={busy}
				disabled={!campaignIdFrom(link)}
				label="Entrar na campanha"
				onPress={() => void enter()}
			/>
		</SheetFrame>
	);
}

// ── Criar e editar ───────────────────────────────────────────────────

const newWorld = "new";

export function CampaignFormScreen({
	route,
}: {
	route: RouteProp<StackParams, "CampaignForm">;
}) {
	const nav = useNav();
	const toast = useToast();
	const { active } = useCampaign();
	const { create, update } = useCampaignActions();
	const worlds = useOwnedWorlds();
	const current = route.params?.edit ? active : null;
	const [newName, setName] = useState<string | null>(null);
	const name = newName ?? current?.name ?? "";
	const [newDescription, setDescription] = useState<string | null>(null);
	const description = newDescription ?? current?.description ?? "";
	const [newSystem, setSystem] = useState<string | null>(null);
	const system = newSystem ?? current?.system ?? "dnd5e";
	const [world, setWorld] = useState<string | null>(null);
	const [worldName, setWorldName] = useState("");
	const [busy, setBusy] = useState(false);
	const chosen =
		world ??
		(worlds.data?.find((w) => w.is_default) ?? worlds.data?.[0])?.id ??
		newWorld;

	async function save() {
		setBusy(true);
		try {
			if (current) {
				await update(current.id, {
					name: name.trim(),
					description: description.trim(),
					system,
				});
				nav.goBack();
			} else {
				await create({
					name,
					description,
					system: system as RpgSystem,
					world: chosen === newWorld ? { name: worldName } : { id: chosen },
				});
				nav.popTo("Tabs", { screen: "Painel" });
				toast.show("Campanha criada. Convide a mesa em Gerenciar.");
			}
		} catch (error) {
			toast.fail(error);
			setBusy(false);
		}
	}

	return (
		<FormFrame
			art={systemArt(system)}
			busy={busy}
			canSave={name.trim() !== "" && (current !== null || !worlds.isPending)}
			dirty={
				name !== (current?.name ?? "") ||
				description !== (current?.description ?? "") ||
				system !== (current?.system ?? "dnd5e")
			}
			onClose={() => nav.goBack()}
			onSave={() => void save()}
			onStep={() => {}}
			saveLabel={current ? "Salvar" : "Criar"}
			step="only"
			steps={[]}
			title={current ? "Editar campanha" : "Nova campanha"}
		>
			<TextField
				label="Nome da campanha"
				maxLength={120}
				onChange={setName}
				value={name}
			/>
			<SystemPicker onChange={setSystem} value={system} />
			<TextField
				label="Do que se trata"
				long
				onChange={setDescription}
				value={description}
			/>
			{!current && worlds.data && worlds.data.length > 0 ? (
				<Choices
					label="Mundo"
					onChange={setWorld}
					options={[
						...worlds.data.map((w) => ({ value: w.id, label: w.name })),
						{ value: newWorld, label: "Mundo novo" },
					]}
					value={chosen}
				/>
			) : null}
			{!current && chosen === newWorld && (worlds.data?.length ?? 0) > 0 ? (
				<TextField
					label="Nome do mundo"
					onChange={setWorldName}
					value={worldName}
				/>
			) : null}
			{current ? null : (
				<Text style={text.small}>
					NPCs, locais e lendas ficam no mundo. Campanhas do mesmo mundo dividem
					esse acervo.
				</Text>
			)}
		</FormFrame>
	);
}

const popular = [
	"dnd5e",
	"dnd2024",
	"tormenta20",
	"ordem",
	"coc",
	"vampire",
	"pathfinder",
];

/** Os mais jogados à vista; a lista toda só quando a pessoa pede. */
function SystemPicker({
	value,
	onChange,
}: {
	value: string;
	onChange: (value: string) => void;
}) {
	const [all, setAll] = useState(false);
	const shown = RPG_SYSTEMS.filter(
		(system) => all || popular.includes(system.value) || system.value === value,
	);
	return (
		<View style={styles.systems}>
			<Text style={text.label}>Sistema</Text>
			<View style={styles.systemList}>
				{shown.map((system) => {
					const selected = system.value === value;
					return (
						<Touchable
							key={system.value}
							accessibilityRole="radio"
							accessibilityState={{ selected }}
							haptic
							onPress={() => onChange(system.value)}
							style={[styles.system, selected && styles.systemOn]}
						>
							<Image
								accessible={false}
								contentFit="cover"
								source={systemArt(system.value)}
								style={StyleSheet.absoluteFill}
							/>
							<LinearGradient
								colors={[
									"hsla(253, 25%, 5%, 0.15)",
									"hsla(253, 25%, 5%, 0.92)",
								]}
								locations={[0, 0.72]}
								style={StyleSheet.absoluteFill}
							/>
							{selected ? (
								<Ionicons
									color={color.primary}
									name="checkmark-circle"
									size={22}
									style={styles.systemMark}
								/>
							) : null}
							<Text
								adjustsFontSizeToFit
								maxFontSizeMultiplier={1.2}
								minimumFontScale={0.8}
								numberOfLines={1}
								style={text.strong}
							>
								{system.label}
							</Text>
							<Text
								maxFontSizeMultiplier={1.2}
								numberOfLines={1}
								style={styles.onArt}
							>
								{taglines[system.value]}
							</Text>
						</Touchable>
					);
				})}
				{all ? null : (
					<Touchable
						onPress={() => setAll(true)}
						style={[styles.system, styles.systemAll]}
					>
						<Text style={[text.strong, styles.systemMore]}>Ver todos</Text>
					</Touchable>
				)}
			</View>
		</View>
	);
}

// ── Gerenciar ────────────────────────────────────────────────────────

const verbs: Record<string, string> = {
	create: "Criou",
	update: "Editou",
	delete: "Excluiu",
};

export function CampaignScreen() {
	const nav = useNav();
	const toast = useToast();
	const insets = useSafeAreaInsets();
	const userId = useUserId();
	const { active, campaigns, isStaff } = useCampaign();
	const members = useMembers();
	const characters = useEntities("character").items;
	const invites = usePendingInvites(active?.id, isStaff);
	const activity = useActivity(active?.id);
	const { revoke, removeMember, remove } = useCampaignActions();
	if (!active) return null;
	const owner = active.myRole === "owner";
	const { id, name } = active;

	const ask = (
		title: string,
		message: string,
		action: string,
		run: () => Promise<unknown>,
	) =>
		Alert.alert(title, message, [
			{ text: "Cancelar", style: "cancel" },
			{
				text: action,
				style: "destructive",
				onPress: () => void run().catch(toast.fail),
			},
		]);

	const toStart = () => nav.popTo("Tabs", { screen: "Painel" });

	return (
		<View style={styles.screen}>
			<ScreenHeader
				onBack={() => nav.goBack()}
				subtitle={systemName(active.system)}
				title={name}
			>
				{owner ? (
					<IconButton
						icon="create-outline"
						label="Editar campanha"
						onPress={() => nav.navigate("CampaignForm", { edit: true })}
						tint={color.primary}
					/>
				) : null}
			</ScreenHeader>
			<ScrollView
				contentContainerStyle={[
					styles.content,
					{ paddingBottom: insets.bottom + 24 },
				]}
			>
				{active.description ? (
					<Text numberOfLines={4} style={text.body}>
						{active.description}
					</Text>
				) : null}

				{isStaff ? (
					<>
						<View style={styles.pair}>
							<Button
								icon="person-add-outline"
								label="Convidar"
								onPress={() => nav.navigate("InvitePerson")}
								style={styles.flex}
							/>
							<Button
								icon="share-outline"
								label="Enviar link"
								onPress={() =>
									void Share.share({
										message: `Entre na minha mesa "${name}" no Arkhiveon: ${webOrigin}/join/${id}`,
									})
								}
								style={styles.flex}
								variant="soft"
							/>
						</View>
						<Text style={text.small}>
							Convide pelo e-mail primeiro: o link só abre para quem já foi
							convidado.
						</Text>
					</>
				) : null}

				<Section title="Na mesa">
					{members.isPending ? (
						<SkeletonRows count={3} />
					) : (
						<View>
							{members.data?.map((member) => {
								const label =
									member.display_name || member.email || "Participante";
								const me = member.user_id === userId;
								const sheets = characters.filter(
									(character) => character.createdBy === member.user_id,
								);
								return (
									<View key={member.membership_id} style={styles.row}>
										<Avatar name={label} size={42} tint={bannerTint(label)} />
										<View style={styles.flex}>
											<Text numberOfLines={1} style={text.strong}>
												{label}
												{me ? " (você)" : ""}
											</Text>
											<Text numberOfLines={1} style={text.small}>
												{[
													roleNames[member.role] ?? member.role,
													member.role === "viewer" &&
														sheets
															.map((character) => character.characterName)
															.join(", "),
												]
													.filter(Boolean)
													.join(" · ")}
											</Text>
										</View>
										{member.role === "viewer" && sheets[0] ? (
											<Touchable
												accessibilityLabel={`Abrir a ficha de ${sheets[0].characterName}`}
												hitSlop={4}
												onPress={() =>
													nav.navigate("Sheet", { id: sheets[0]?.id ?? "" })
												}
											>
												<CharacterAvatar character={sheets[0]} size={42} />
											</Touchable>
										) : null}
										{owner && !me ? (
											<IconButton
												icon="person-remove-outline"
												label={`Tirar ${label} da mesa`}
												onPress={() =>
													ask(
														`Tirar ${label} da mesa?`,
														"A pessoa deixa de ver a campanha. As fichas continuam.",
														"Tirar",
														() => removeMember(id, member.user_id),
													)
												}
												tint={color.mutedForeground}
											/>
										) : null}
									</View>
								);
							})}
							{invites.data?.map((invite) => (
								<View key={invite.id} style={styles.row}>
									<View style={styles.waiting}>
										<Ionicons
											name="mail-outline"
											size={20}
											color={color.warning}
										/>
									</View>
									<View style={styles.flex}>
										<Text numberOfLines={1} style={text.strong}>
											{invite.email}
										</Text>
										<Text style={text.small}>
											{roleNames[invite.role]} · esperando resposta
										</Text>
									</View>
									<IconButton
										icon="close"
										label={`Cancelar convite de ${invite.email}`}
										onPress={() =>
											ask(
												"Cancelar o convite?",
												`${invite.email} não vai mais poder entrar por ele.`,
												"Cancelar convite",
												() => revoke(id, invite.id),
											)
										}
										tint={color.mutedForeground}
									/>
								</View>
							))}
						</View>
					)}
				</Section>

				{activity.data?.length ? (
					<Section title="Últimas mudanças">
						<View>
							{activity.data.map((entry) => (
								<Touchable
									key={entry.id}
									disabled={entry.action === "delete"}
									onPress={() =>
										entry.entity_kind === "character"
											? nav.navigate("Sheet", { id: entry.entity_id })
											: nav.navigate("Detail", {
													kind: entry.entity_kind as Exclude<Kind, "character">,
													id: entry.entity_id,
												})
									}
									style={styles.change}
								>
									<Text numberOfLines={1} style={[text.body, styles.flex]}>
										<Text style={styles.verb}>
											{verbs[entry.action] ?? entry.action}{" "}
										</Text>
										{entry.entity_name}
									</Text>
									<Text style={text.label}>
										{new Date(entry.created_at).toLocaleDateString("pt-BR", {
											day: "2-digit",
											month: "2-digit",
										})}
									</Text>
								</Touchable>
							))}
						</View>
					</Section>
				) : null}

				{owner ? (
					campaigns.length > 1 ? (
						<Button
							icon="trash-outline"
							label="Excluir campanha"
							onPress={() =>
								ask(
									`Excluir ${name}?`,
									"Fichas e sessões somem para toda a mesa e não podem ser recuperadas.",
									"Excluir campanha",
									async () => {
										await remove(id);
										toStart();
									},
								)
							}
							variant="quietDanger"
						/>
					) : null
				) : (
					<Button
						icon="exit-outline"
						label="Sair da campanha"
						onPress={() =>
							ask(
								`Sair de ${name}?`,
								"Para voltar, você vai precisar de outro convite.",
								"Sair",
								async () => {
									await removeMember(id, userId);
									toStart();
								},
							)
						}
						variant="quietDanger"
					/>
				)}
			</ScrollView>
		</View>
	);
}

export function InvitePersonScreen() {
	const nav = useNav();
	const toast = useToast();
	const { active } = useCampaign();
	const { invite } = useCampaignActions();
	const [email, setEmail] = useState("");
	const [role, setRole] = useState("viewer");
	const [busy, setBusy] = useState(false);
	const valid = /^\S+@\S+\.\S+$/.test(email.trim());

	async function send() {
		if (!active) return;
		setBusy(true);
		try {
			await invite(active, email, role === "editor" ? "editor" : "viewer");
			nav.goBack();
			toast.show("Convite criado. Ele aparece quando a pessoa abrir o app.");
		} catch (error) {
			toast.fail(error);
			setBusy(false);
		}
	}

	return (
		<SheetFrame title="Convidar para a mesa">
			<TextField
				autoCapitalize="none"
				autoComplete="off"
				autoCorrect={false}
				autoFocus
				keyboardType="email-address"
				label="E-mail da conta da pessoa"
				onChange={setEmail}
				value={email}
			/>
			<Choices
				label="Entra como"
				onChange={setRole}
				options={[
					{ value: "viewer", label: "Jogador" },
					{ value: "editor", label: "Co-mestre" },
				]}
				value={role}
			/>
			<Button
				busy={busy}
				disabled={!valid}
				label="Convidar"
				onPress={() => void send()}
			/>
		</SheetFrame>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	screen: { flex: 1, backgroundColor: color.background },
	content: { gap: 20, paddingHorizontal: gutter },
	sheetScreen: { flex: 1, backgroundColor: color.card },
	sheet: { padding: gutter, paddingTop: 24, paddingBottom: 32 },
	sheetTitle: { paddingBottom: 6 },
	pair: { flexDirection: "row", gap: 10, marginTop: 4 },
	row: {
		minHeight: 62,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	campaign: {
		minHeight: 88,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		marginBottom: 10,
		paddingHorizontal: 14,
		paddingVertical: 12,
		overflow: "hidden",
		borderRadius: radius.lg,
		borderWidth: 2,
		borderColor: color.border,
		backgroundColor: color.card,
	},
	campaignOn: { paddingRight: 72, borderColor: color.primary },
	gear: {
		position: "absolute",
		right: 14,
		top: 0,
		bottom: 10,
		justifyContent: "center",
	},
	campaignName: {
		color: color.foreground,
		fontFamily: font.display,
		fontSize: 17,
		lineHeight: 23,
	},
	onArt: {
		color: "hsl(250, 25%, 84%)",
		fontFamily: font.medium,
		fontSize: 12.5,
		lineHeight: 18,
	},
	waiting: {
		width: 42,
		height: 42,
		borderRadius: 12,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: color.warningMuted,
	},
	change: {
		minHeight: 46,
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
		opacity: 1,
	},
	verb: { color: color.mutedForeground },
	systems: { gap: 6 },
	systemList: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	system: {
		flexBasis: "46%",
		flexGrow: 1,
		minHeight: 96,
		justifyContent: "flex-end",
		padding: 11,
		overflow: "hidden",
		borderRadius: radius.md,
		borderWidth: 2,
		borderColor: color.border,
		backgroundColor: color.card,
	},
	systemOn: { borderColor: color.primary },
	systemMark: { position: "absolute", right: 8, top: 8 },
	systemAll: { alignItems: "center", justifyContent: "center" },
	systemMore: { color: color.primary },
});
