import Ionicons from "@expo/vector-icons/Ionicons";
import { useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import {
	Alert,
	RefreshControl,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import type { Campaign, Character } from "@/lib/store/types";
import { useCampaign } from "../campaign";
import { classLine, healthMax, systemName } from "../character";
import {
	answerInvite,
	useCanCreate,
	useEntities,
	useInvites,
	useLibraryEnabled,
} from "../data";
import { entitySubtitle, type IconName } from "../entities";
import { useNav } from "../navigation";
import { CharacterAvatar } from "../portraits";
import { useProfile, useUserId } from "../session";
import { color, font, gutter, radius, text } from "../theme";
import {
	Appear,
	Avatar,
	Button,
	Card,
	Failure,
	HpBar,
	IconButton,
	Section,
	Skeleton,
	Touchable,
	useToast,
} from "../ui";

const roles = { owner: "Mestre", editor: "Co-mestre", viewer: "Jogador" };

export function DashboardScreen() {
	const insets = useSafeAreaInsets();
	const nav = useNav();
	const client = useQueryClient();
	const userId = useUserId();
	const profile = useProfile();
	const { active, isStaff } = useCampaign();
	const characters = useEntities("character");
	const sessions = useEntities("session");
	const library = useLibraryEnabled();
	const canLog = useCanCreate("session");
	const [refreshing, setRefreshing] = useState(false);

	if (!active) return <NoCampaign />;

	const mine = characters.items.filter((c) => c.createdBy === userId);
	const featured = isStaff ? undefined : mine[0];
	const party = characters.items.filter((c) => c.id !== featured?.id);
	const last = sessions.items[0];
	return (
		<ScrollView
			contentContainerStyle={[styles.content, { paddingTop: insets.top + 6 }]}
			refreshControl={
				<RefreshControl
					onRefresh={() => {
						setRefreshing(true);
						void client.invalidateQueries().finally(() => setRefreshing(false));
					}}
					refreshing={refreshing}
					tintColor={color.primary}
				/>
			}
			style={styles.screen}
		>
			<Invites />
			<Appear>
				<Hero
					avatarUrl={profile.photo}
					campaign={active}
					userName={profile.name}
				/>
			</Appear>

			{characters.isError ? (
				<Card>
					<Failure
						error={characters.error}
						onRetry={() => void characters.refetch()}
					/>
				</Card>
			) : characters.isPending ? (
				<View style={styles.waiting}>
					<Skeleton style={styles.waitingCard} />
					<Skeleton style={styles.waitingCard} />
				</View>
			) : (
				<Appear key={active.id} order={1} style={styles.group}>
					{featured ? <MyCharacter character={featured} /> : null}
					{party.length > 0 ? (
						<Section
							action="Ver todos"
							onAction={() => nav.navigate("Tabs", { screen: "Personagens" })}
							title="Grupo"
						>
							<ScrollView
								contentContainerStyle={styles.party}
								horizontal
								showsHorizontalScrollIndicator={false}
								style={styles.bleed}
							>
								{party.slice(0, 12).map((character) => (
									<PartyMember key={character.id} character={character} />
								))}
							</ScrollView>
						</Section>
					) : featured ? null : isStaff ? (
						<View style={styles.start}>
							<Button
								icon="add"
								label="Criar ficha"
								onPress={() => nav.navigate("NewCharacter")}
								style={styles.startButton}
								variant="soft"
							/>
							<Button
								icon="person-add-outline"
								label="Chamar gente"
								onPress={() => nav.navigate("Campaign")}
								style={styles.startButton}
								variant="soft"
							/>
						</View>
					) : (
						<Text style={text.small}>
							As fichas do grupo aparecem aqui assim que o mestre as criar.
						</Text>
					)}
				</Appear>
			)}

			{last ? (
				<Appear order={2}>
					<Touchable
						accessibilityLabel={`Última sessão: ${last.title}`}
						onPress={() =>
							nav.navigate("Detail", { kind: "session", id: last.id })
						}
					>
						<Card style={styles.last}>
							<Text style={text.label}>
								{["Onde paramos", entitySubtitle("session", last)]
									.filter(Boolean)
									.join(" · ")}
							</Text>
							<Text numberOfLines={1} style={text.heading}>
								{last.title || `Sessão ${last.number}`}
							</Text>
							{last.cliffhanger || last.summary ? (
								<Text numberOfLines={2} style={text.small}>
									{last.cliffhanger || last.summary}
								</Text>
							) : null}
						</Card>
					</Touchable>
				</Appear>
			) : null}

			<Appear order={3} style={styles.shortcuts}>
				{canLog ? (
					<Shortcut
						icon="create-outline"
						label="Registrar"
						onPress={() => nav.navigate("Form", { kind: "session" })}
					/>
				) : (
					<Shortcut
						icon="people-outline"
						label="NPCs"
						onPress={() => nav.navigate("World", { kind: "npc" })}
					/>
				)}
				<Shortcut
					icon="compass-outline"
					label="Missões"
					onPress={() => nav.navigate("Quests")}
				/>
				<Shortcut
					icon="images-outline"
					label="Imagens"
					onPress={() => nav.navigate("Images")}
				/>
				{library ? (
					<Shortcut
						icon="library-outline"
						label="Biblioteca"
						onPress={() => nav.navigate("Library")}
					/>
				) : (
					<Shortcut
						icon="diamond-outline"
						label="Itens"
						onPress={() => nav.navigate("World", { kind: "item" })}
					/>
				)}
			</Appear>
		</ScrollView>
	);
}

/** A marca do app, gravada ao fundo do cartaz da campanha. */
const D20 = () => (
	<View pointerEvents="none" style={styles.heroDie}>
		<Svg height="100%" viewBox="0 0 100 100" width="100%">
			<Path
				d="M50 4 90 27v46L50 96 10 73V27ZM50 4 28 37h44ZM28 37 50 76l22-39M10 27l18 10L10 73l40 3 40-3-18-36 18-10M50 76v20"
				fill="none"
				stroke={color.onPrimary}
				strokeLinejoin="round"
				strokeWidth={1.1}
			/>
		</Svg>
	</View>
);

function Hero({
	campaign,
	userName,
	avatarUrl,
}: {
	campaign: Campaign;
	userName: string;
	avatarUrl?: string;
}) {
	const nav = useNav();
	return (
		<LinearGradient
			colors={[color.heroFrom, color.heroTo]}
			end={{ x: 1, y: 1 }}
			start={{ x: 0, y: 0 }}
			style={styles.hero}
		>
			<D20 />
			<View style={styles.heroTop}>
				<Touchable
					accessibilityLabel={`Campanha ${campaign.name}. Trocar campanha`}
					onPress={() => nav.navigate("Campaigns")}
					style={styles.flex}
				>
					<View style={styles.heroSwitch}>
						<Text numberOfLines={1} style={styles.heroMeta}>
							{`${roles[campaign.myRole ?? "viewer"]} · ${systemName(campaign.system)}`}
						</Text>
						<Ionicons
							name="chevron-expand"
							size={15}
							color={styles.heroMeta.color}
						/>
					</View>
					<Text
						accessibilityRole="header"
						maxFontSizeMultiplier={1.2}
						numberOfLines={2}
						style={styles.heroTitle}
					>
						{campaign.name}
					</Text>
				</Touchable>
				<Touchable
					accessibilityLabel="Conta"
					onPress={() => nav.navigate("Account")}
				>
					<Avatar name={userName} size={44} uri={avatarUrl} />
				</Touchable>
			</View>
			<Touchable
				accessibilityLabel="Entrar na mesa"
				haptic
				onPress={() =>
					nav.navigate("Web", {
						path: `/campaigns/${campaign.id}/vtt`,
						title: "Mesa",
						fullScreen: true,
					})
				}
				style={styles.heroButton}
			>
				<Ionicons name="play" size={17} color={color.heroTo} />
				<Text maxFontSizeMultiplier={1.2} style={styles.heroButtonLabel}>
					Entrar na mesa
				</Text>
			</Touchable>
		</LinearGradient>
	);
}

function MyCharacter({ character }: { character: Character }) {
	const nav = useNav();
	const max = healthMax(character);
	return (
		<Card style={styles.mine}>
			<Touchable
				accessibilityLabel={`Abrir a ficha de ${character.characterName}`}
				onPress={() => nav.navigate("Sheet", { id: character.id })}
				style={styles.mineMain}
			>
				<CharacterAvatar character={character} size={60} />
				<View style={[styles.flex, styles.tight]}>
					<Text numberOfLines={1} style={text.heading}>
						{character.characterName || "Sem nome"}
					</Text>
					<Text numberOfLines={1} style={text.small}>
						{classLine(character)}
					</Text>
					<HpBar current={character.health} max={max} />
				</View>
			</Touchable>
			<Touchable
				accessibilityLabel={`Pontos de vida: ${character.health} de ${max}. Ajustar`}
				haptic
				onPress={() => nav.navigate("Hp", { id: character.id })}
				style={styles.mineHp}
			>
				<Text maxFontSizeMultiplier={1.2} style={text.number}>
					{character.health}
				</Text>
				<Text maxFontSizeMultiplier={1.2} style={text.label}>
					de {max} PV
				</Text>
			</Touchable>
		</Card>
	);
}

function PartyMember({ character }: { character: Character }) {
	const nav = useNav();
	const name = character.characterName || "Sem nome";
	return (
		<Touchable
			accessibilityLabel={`${name}, ${character.health} pontos de vida`}
			onPress={() => nav.navigate("Sheet", { id: character.id })}
			style={styles.member}
		>
			<CharacterAvatar character={character} size={60} />
			<HpBar current={character.health} height={4} max={healthMax(character)} />
			<Text
				maxFontSizeMultiplier={1.2}
				numberOfLines={1}
				style={styles.memberName}
			>
				{name.split(" ")[0]}
			</Text>
		</Touchable>
	);
}

function Shortcut({
	icon,
	label,
	onPress,
}: {
	icon: IconName;
	label: string;
	onPress: () => void;
}) {
	return (
		<Touchable onPress={onPress} style={styles.shortcut}>
			<Ionicons name={icon} size={22} color={color.primary} />
			<Text
				maxFontSizeMultiplier={1.15}
				numberOfLines={1}
				style={styles.shortcutLabel}
			>
				{label}
			</Text>
		</Touchable>
	);
}

function Invites() {
	const invites = useInvites();
	const { reload, select } = useCampaign();
	const toast = useToast();
	const [busy, setBusy] = useState(false);
	const invite = invites.data?.[0];
	if (!invite) return null;

	async function answer(accept: boolean) {
		if (!invite) return;
		setBusy(true);
		try {
			await answerInvite(invite.id, accept);
			await invites.refetch();
			if (accept) {
				await reload();
				select(invite.campaignId);
			}
		} catch (error) {
			toast.fail(error);
		} finally {
			setBusy(false);
		}
	}

	return (
		<Card style={styles.invite}>
			<View style={styles.flex}>
				<Text style={text.label}>Convite para a mesa</Text>
				<Text numberOfLines={1} style={text.strong}>
					{invite.name}
				</Text>
			</View>
			<IconButton
				disabled={busy}
				icon="close"
				label={`Recusar convite de ${invite.name}`}
				onPress={() =>
					Alert.alert(`Recusar ${invite.name}?`, undefined, [
						{ text: "Voltar", style: "cancel" },
						{
							text: "Recusar",
							style: "destructive",
							onPress: () => void answer(false),
						},
					])
				}
				tint={color.mutedForeground}
			/>
			<Button
				busy={busy}
				label="Entrar"
				onPress={() => void answer(true)}
				style={styles.inviteButton}
			/>
		</Card>
	);
}

/** Conta nova: aceitar um convite ou criar a primeira campanha. */
function NoCampaign() {
	const nav = useNav();
	const insets = useSafeAreaInsets();
	return (
		<ScrollView
			contentContainerStyle={[
				styles.content,
				styles.welcome,
				{ paddingTop: insets.top + 16 },
			]}
			style={styles.screen}
		>
			<Invites />
			<LinearGradient
				colors={[color.heroFrom, color.heroTo]}
				style={[styles.hero, styles.welcomeHero]}
			>
				<Text style={styles.heroTitle}>Toda crônica começa por uma mesa</Text>
				<Text style={styles.welcomeText}>
					Crie sua campanha ou peça ao mestre um convite para o seu e-mail.
				</Text>
			</LinearGradient>
			<Button
				icon="add"
				label="Criar campanha"
				onPress={() => nav.navigate("CampaignForm")}
			/>
			<Button
				icon="link-outline"
				label="Tenho um link de convite"
				onPress={() => nav.navigate("JoinCampaign")}
				variant="soft"
			/>
			<Button
				label="Conta"
				onPress={() => nav.navigate("Account")}
				variant="ghost"
			/>
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	start: { flexDirection: "row", gap: 10 },
	startButton: { flex: 1 },
	flex: { flex: 1, minWidth: 0 },
	tight: { gap: 4 },
	screen: { flex: 1, backgroundColor: color.background },
	content: { gap: 16, paddingHorizontal: gutter, paddingBottom: 20 },
	group: { gap: 16 },
	heroTop: { flex: 1, flexDirection: "row", alignItems: "flex-start", gap: 12 },
	heroSwitch: { flexDirection: "row", alignItems: "center", gap: 4 },
	hero: {
		minHeight: 168,
		padding: 18,
		gap: 16,
		borderRadius: 24,
		overflow: "hidden",
	},
	heroDie: {
		position: "absolute",
		right: -46,
		bottom: -58,
		width: 220,
		height: 220,
		opacity: 0.16,
		transform: [{ rotate: "-12deg" }],
	},
	heroMeta: {
		flexShrink: 1,
		color: "hsla(255, 80%, 92%, 0.8)",
		fontFamily: font.medium,
		fontSize: 13,
	},
	heroTitle: {
		color: color.onPrimary,
		fontFamily: font.display,
		fontSize: 22,
		lineHeight: 29,
		marginTop: 4,
	},
	heroButton: {
		alignSelf: "flex-start",
		minHeight: 46,
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		paddingHorizontal: 18,
		borderRadius: radius.md,
		backgroundColor: color.onPrimary,
	},
	heroButtonLabel: {
		color: color.heroTo,
		fontFamily: font.bold,
		fontSize: 15,
	},
	mine: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12 },
	mineMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
	mineHp: {
		minWidth: 72,
		minHeight: 56,
		paddingHorizontal: 8,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: radius.md,
		backgroundColor: color.elevated,
	},
	bleed: { marginHorizontal: -gutter },
	party: { gap: 14, paddingHorizontal: gutter },
	member: { width: 60, gap: 6, alignItems: "center" },
	memberName: {
		color: color.foreground,
		fontFamily: font.medium,
		fontSize: 12,
	},
	last: { gap: 4 },
	shortcuts: { flexDirection: "row", gap: 8 },
	shortcut: {
		flex: 1,
		minHeight: 72,
		gap: 6,
		paddingHorizontal: 4,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: radius.lg,
		backgroundColor: color.card,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: color.border,
	},
	shortcutLabel: {
		color: color.foreground,
		fontFamily: font.medium,
		fontSize: 12,
	},
	invite: {
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		padding: 10,
		paddingLeft: 14,
		borderColor: color.primary,
	},
	inviteButton: { minHeight: 44 },
	waiting: { gap: 12 },
	waitingCard: { height: 84, borderRadius: radius.lg },
	welcome: { flexGrow: 1, justifyContent: "center" },
	welcomeHero: { justifyContent: "flex-end", minHeight: 240 },
	welcomeText: { ...text.body, color: "hsla(255, 80%, 94%, 0.85)" },
});
