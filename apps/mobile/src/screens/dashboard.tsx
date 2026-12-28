import Ionicons from "@expo/vector-icons/Ionicons";
import { useQueryClient } from "@tanstack/react-query";
import { Image, type ImageSource } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { type ReactNode, useState } from "react";
import {
	Alert,
	RefreshControl,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Campaign, Character } from "@/lib/store/types";
import { countdown, dayLabel, nextSession, useCampaignData } from "../agenda";
import { useCampaign } from "../campaign";
import { usePendingInvites } from "../campaign-data";
import { classLine, healthMax, systemName } from "../character";
import { D20 as Die } from "../d20";
import {
	answerInvite,
	useCanCreate,
	useEntities,
	useInvites,
	useLibraryEnabled,
	useMembers,
} from "../data";
import { useDice } from "../dice";
import { entitySubtitle, type IconName } from "../entities";
import { Icon } from "../icon";
import { Mascot } from "../mascot";
import { useNav } from "../navigation";
import { useProfile, useUserId } from "../session";
import { color, font, gutter, radius, text } from "../theme";
import { ink, toneOf } from "../tones";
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
	usePull,
	useToast,
} from "../ui";
import { kindArt, shortcutArt } from "../world-art";
import { CharacterBackdrop, CharacterPortrait } from "./character-art";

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
	const pull = usePull(() => client.invalidateQueries());

	if (!active) return <NoCampaign />;

	const mine = characters.items.filter((c) => c.createdBy === userId);
	const featured = isStaff ? undefined : mine[0];
	const party = characters.items.filter((c) => c.id !== featured?.id);
	const last = sessions.items[0];
	return (
		<ScrollView
			contentContainerStyle={[styles.content, { paddingTop: insets.top + 6 }]}
			refreshControl={<RefreshControl {...pull} tintColor={color.primary} />}
			style={styles.screen}
		>
			<Invites />
			<Appear style={styles.lead}>
				<Greeting
					avatarUrl={profile.photo}
					campaign={active}
					userName={profile.name}
				/>
				<Hero campaign={active} />
			</Appear>

			{characters.isError && characters.items.length === 0 ? (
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
			) : isStaff && characters.items.length === 0 ? null : (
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
					) : featured || isStaff ? null : (
						<Text style={text.small}>
							As fichas do grupo aparecem aqui assim que o mestre as criar.
						</Text>
					)}
				</Appear>
			)}

			{active.myRole === "owner" &&
			characters.data &&
			sessions.data &&
			(characters.items.length === 0 || sessions.items.length === 0) ? (
				<Appear key={`passos-${active.id}`} order={2}>
					<FirstSteps
						campaignId={active.id}
						hasCharacter={characters.items.length > 0}
						hasSession={sessions.items.length > 0}
					/>
				</Appear>
			) : null}

			{sessions.data && sessions.items.length === 0 ? (
				<Appear key={`dicas-${active.id}`} order={2}>
					<Tips canLog={canLog} />
				</Appear>
			) : null}

			{last ? (
				<Appear order={2}>
					<Touchable
						accessibilityLabel={`Última sessão: ${last.title}`}
						onPress={() =>
							nav.navigate("Detail", { kind: "session", id: last.id })
						}
					>
						<Card style={styles.last}>
							<Image
								accessible={false}
								contentFit="cover"
								source={kindArt.lore}
								style={styles.lastArt}
							/>
							<LinearGradient
								colors={[color.card, "hsla(252, 18%, 9%, 0.35)"]}
								end={{ x: 1, y: 0 }}
								start={{ x: 0.45, y: 0 }}
								style={StyleSheet.absoluteFill}
							/>
							<Text style={text.label}>
								{["Onde paramos", entitySubtitle("session", last)]
									.filter(Boolean)
									.join(" · ")}
							</Text>
							<Text
								maxFontSizeMultiplier={1.2}
								numberOfLines={2}
								style={styles.lastTitle}
							>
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
						art={shortcutArt.log}
						icon="create-outline"
						label="Registrar"
						onPress={() => nav.navigate("Form", { kind: "session" })}
					/>
				) : (
					<Shortcut
						art={kindArt.npc}
						icon="RpgParty"
						label="NPCs"
						onPress={() => nav.navigate("World", { kind: "npc" })}
					/>
				)}
				<Shortcut
					art={shortcutArt.quests}
					icon="RpgQuest"
					label="Missões"
					onPress={() => nav.navigate("Quests")}
				/>
				<Shortcut
					art={shortcutArt.images}
					icon="RpgGallery"
					label="Imagens"
					onPress={() => nav.navigate("Images")}
				/>
				{library ? (
					<Shortcut
						art={shortcutArt.library}
						icon="RpgLibrary"
						label="Biblioteca"
						onPress={() => nav.navigate("Library")}
					/>
				) : (
					<Shortcut
						art={kindArt.item}
						icon="RpgChest"
						label="Itens"
						onPress={() => nav.navigate("World", { kind: "item" })}
					/>
				)}
			</Appear>
		</ScrollView>
	);
}

/**
 * Dicas do Grimório, ideia do app do Gabriel (PR #274). Só aparecem
 * enquanto a campanha não tem sessão registrada, para não pesar depois.
 */
function Tips({ canLog }: { canLog: boolean }) {
	const nav = useNav();
	const roll = useDice();
	const tips: { title: string; art: ReactNode; go: () => void }[] = [
		{
			title: "Role um d20 a qualquer hora",
			art: <Die size={64} value={20} />,
			go: () => roll({ label: "d20", modifier: 0 }),
		},
		{
			title: "Jogue no mapa com o grupo",
			art: <Icon name="RpgMap" size={52} color={color.primary} />,
			go: () => nav.navigate("Table"),
		},
		canLog
			? {
					title: "Anote a sessão enquanto ela acontece",
					art: (
						<Ionicons name="create-outline" size={52} color={color.primary} />
					),
					go: () => nav.navigate("Form", { kind: "session" }),
				}
			: {
					title: "Abra as fichas do grupo",
					art: <Icon name="RpgHero" size={52} color={color.primary} />,
					go: () => nav.navigate("Tabs", { screen: "Personagens" }),
				},
	];
	return (
		<Section title="Dicas do Grimório">
			<ScrollView
				contentContainerStyle={styles.party}
				horizontal
				showsHorizontalScrollIndicator={false}
				style={styles.bleed}
			>
				{tips.map((tip) => (
					<Touchable key={tip.title} onPress={tip.go}>
						<LinearGradient
							colors={[color.heroFrom, color.heroTo]}
							end={{ x: 1, y: 1 }}
							start={{ x: 0, y: 0 }}
							style={styles.tip}
						>
							<View style={styles.tipArt}>{tip.art}</View>
							<Text numberOfLines={3} style={[text.strong, styles.tipText]}>
								{tip.title}
							</Text>
						</LinearGradient>
					</Touchable>
				))}
			</ScrollView>
		</Section>
	);
}

/** Quem está jogando: conta à esquerda, um d20 sempre à mão à direita. */
function Greeting({
	campaign,
	userName,
	avatarUrl,
}: {
	campaign: Campaign;
	userName: string;
	avatarUrl?: string;
}) {
	const nav = useNav();
	const roll = useDice();
	return (
		<View style={styles.greeting}>
			<Touchable
				accessibilityLabel={`Conta de ${userName}`}
				onPress={() => nav.navigate("Account")}
				style={styles.account}
			>
				<Avatar name={userName} size={44} uri={avatarUrl} />
				<View style={styles.flex}>
					<Text
						maxFontSizeMultiplier={1.2}
						numberOfLines={1}
						style={text.heading}
					>
						{userName}
					</Text>
					<Text
						maxFontSizeMultiplier={1.2}
						numberOfLines={1}
						style={text.small}
					>
						{`${roles[campaign.myRole ?? "viewer"]} · ${systemName(campaign.system)}`}
					</Text>
				</View>
			</Touchable>
			<IconButton
				filled
				icon="search"
				label="Buscar na campanha"
				onPress={() => nav.navigate("Search")}
			/>
			<Touchable
				accessibilityLabel="Rolar um d20"
				onPress={() => roll({ label: "d20", modifier: 0 })}
				style={styles.quickDie}
			>
				<Die size={34} />
			</Touchable>
		</View>
	);
}

/** O motivo de abrir o app: qual é a mesa, quando é e como entrar nela. */
function Hero({ campaign }: { campaign: Campaign }) {
	const nav = useNav();
	const { data } = useCampaignData();
	const now = new Date();
	const day = nextSession(data?.agenda, now);
	const owner = campaign.myRole === "owner";
	return (
		<LinearGradient
			colors={[color.heroFrom, color.heroTo]}
			end={{ x: 1, y: 1 }}
			start={{ x: 0, y: 0 }}
			style={styles.hero}
		>
			<View style={styles.heroMestre}>
				<Mascot pose="perguntar" size={186} />
			</View>
			<View style={styles.heroText}>
				<Touchable
					accessibilityLabel={`Campanha ${campaign.name}. Trocar campanha`}
					hitSlop={{ top: 14, bottom: 4 }}
					onPress={() => nav.navigate("Campaigns")}
					style={styles.heroSwitch}
				>
					<Text
						maxFontSizeMultiplier={1.2}
						numberOfLines={2}
						style={
							day ? styles.heroName : [styles.heroTitle, styles.heroTitleAlone]
						}
					>
						{campaign.name}
					</Text>
					<Ionicons
						name="chevron-expand"
						size={16}
						color={styles.heroName.color}
					/>
				</Touchable>
				{day ? (
					<SessionDay day={day} now={now} owner={owner} />
				) : data && owner ? (
					<Touchable
						hitSlop={{ top: 4, bottom: 4 }}
						onPress={() => nav.navigate("Schedule")}
						style={styles.schedule}
					>
						<Ionicons
							name="calendar-outline"
							size={16}
							color={color.onPrimary}
						/>
						<Text maxFontSizeMultiplier={1.2} style={styles.scheduleLabel}>
							Marcar sessão
						</Text>
					</Touchable>
				) : null}
			</View>
			<Touchable
				accessibilityLabel="Entrar na mesa"
				haptic
				onPress={() => nav.navigate("Table")}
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

/** Quanto falta para jogar. Só o mestre marca; o resto da mesa acompanha. */
function SessionDay({
	day,
	now,
	owner,
}: {
	day: Date;
	now: Date;
	owner: boolean;
}) {
	const nav = useNav();
	const label = `Próxima sessão: ${dayLabel(day)}. ${countdown(day, now)}`;
	const content = (
		<>
			<Text
				adjustsFontSizeToFit
				maxFontSizeMultiplier={1.2}
				numberOfLines={1}
				style={styles.heroTitle}
			>
				{countdown(day, now)}
			</Text>
			<View style={styles.heroDay}>
				<Text maxFontSizeMultiplier={1.2} style={styles.heroMeta}>
					{dayLabel(day)}
				</Text>
				{owner ? (
					<Ionicons name="pencil" size={13} color={styles.heroMeta.color} />
				) : null}
			</View>
		</>
	);
	return owner ? (
		<Touchable
			accessibilityLabel={`${label}. Mudar`}
			onPress={() => nav.navigate("Schedule")}
		>
			{content}
		</Touchable>
	) : (
		<View accessibilityLabel={label} accessible>
			{content}
		</View>
	);
}

/** Campanha nova: o que falta para a mesa ganhar vida. Some com ficha e sessão. */
function FirstSteps({
	campaignId,
	hasCharacter,
	hasSession,
}: {
	campaignId: string;
	hasCharacter: boolean;
	hasSession: boolean;
}) {
	const nav = useNav();
	const { data } = useCampaignData();
	const npcs = useEntities("npc");
	const members = useMembers();
	const invites = usePendingInvites(campaignId, true);
	const steps: {
		label: string;
		icon: IconName;
		done: boolean;
		go: () => void;
	}[] = [
		{
			label: "Chame os jogadores",
			icon: "person-add-outline",
			done: (members.data?.length ?? 0) > 1 || Boolean(invites.data?.length),
			go: () => nav.navigate("InvitePerson"),
		},
		{
			label: "Crie a primeira ficha",
			icon: "RpgHero",
			done: hasCharacter,
			go: () => nav.navigate("NewCharacter"),
		},
		{
			label: "Anote um NPC",
			icon: "RpgParty",
			done: npcs.items.length > 0,
			go: () => nav.navigate("Form", { kind: "npc" }),
		},
		{
			label: "Registre a primeira sessão",
			icon: "RpgSession",
			done: hasSession,
			go: () => nav.navigate("Form", { kind: "session" }),
		},
	];
	const roll = data?.firstRoll;
	const done = steps.filter((step) => step.done).length + (roll ? 1 : 0);
	return (
		<Section
			aside={
				<Text style={text.small}>
					{done} de {steps.length + (roll ? 1 : 0)}
				</Text>
			}
			title="Primeiros passos"
		>
			<Card style={styles.steps}>
				{roll ? (
					<View style={styles.step}>
						<View style={styles.stepIcon}>
							<Die size={32} />
						</View>
						<Text style={[text.body, styles.stepDone]}>
							Primeiro d20: deu {roll}
						</Text>
					</View>
				) : null}
				{steps.map((step) =>
					step.done ? (
						<View
							key={step.label}
							accessibilityLabel={`${step.label}: feito`}
							accessible
							style={styles.step}
						>
							<View style={[styles.stepIcon, styles.stepBox]}>
								<Ionicons name="checkmark" size={18} color={color.success} />
							</View>
							<Text style={[text.body, styles.stepDone]}>{step.label}</Text>
						</View>
					) : (
						<Touchable key={step.label} onPress={step.go} style={styles.step}>
							<View style={[styles.stepIcon, styles.stepBox]}>
								<Icon name={step.icon} size={18} color={color.primary} />
							</View>
							<Text numberOfLines={1} style={[text.strong, styles.flex]}>
								{step.label}
							</Text>
							<Ionicons
								name="chevron-forward"
								size={17}
								color={color.mutedForeground}
							/>
						</Touchable>
					),
				)}
			</Card>
		</Section>
	);
}

function MyCharacter({ character }: { character: Character }) {
	const nav = useNav();
	const max = healthMax(character);
	return (
		<Card style={styles.mine}>
			<CharacterBackdrop character={character} />
			<Touchable
				accessibilityLabel={`Abrir a ficha de ${character.characterName}`}
				onPress={() => nav.navigate("Sheet", { id: character.id })}
				style={styles.mineMain}
			>
				<View style={styles.mineGap} />
				<View style={[styles.flex, styles.tight]}>
					<Text numberOfLines={1} style={text.heading}>
						{character.characterName || "Sem nome"}
					</Text>
					<Text
						numberOfLines={1}
						style={[text.small, { color: ink(toneOf(character)) }]}
					>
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
				<Text
					maxFontSizeMultiplier={1.2}
					style={[text.number, character.health <= 0 && styles.mineDown]}
				>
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
			style={[styles.member, character.health <= 0 && styles.memberDown]}
		>
			<CharacterPortrait character={character} />
			<Text
				adjustsFontSizeToFit
				maxFontSizeMultiplier={1.2}
				minimumFontScale={0.75}
				numberOfLines={1}
				style={styles.memberName}
			>
				{name.split(" ")[0]}
			</Text>
			<HpBar current={character.health} height={4} max={healthMax(character)} />
		</Touchable>
	);
}

function Shortcut({
	art,
	icon,
	label,
	onPress,
}: {
	art: ImageSource;
	icon: IconName;
	label: string;
	onPress: () => void;
}) {
	return (
		<Touchable
			accessibilityLabel={label}
			onPress={onPress}
			style={styles.shortcut}
		>
			<Image
				accessible={false}
				contentFit="cover"
				source={art}
				style={StyleSheet.absoluteFill}
			/>
			<LinearGradient
				colors={["hsla(256, 60%, 20%, 0.5)", "hsla(253, 30%, 4%, 0.92)"]}
				locations={[0, 0.85]}
				style={StyleSheet.absoluteFill}
			/>
			<Icon name={icon} size={24} color={color.foreground} />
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
	const firstName = useProfile().name.split(" ")[0];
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
			<View style={styles.welcomeArt}>
				<Appear>
					<Mascot pose="acenar" size={300} />
				</Appear>
				<Appear order={2}>
					<Text
						accessibilityRole="header"
						style={[text.title, styles.welcomeText]}
					>
						{firstName ? `Oi, ${firstName}!` : "Oi!"}
					</Text>
					<Text style={[text.body, styles.welcomeText, styles.welcomeNote]}>
						Eu sou o Grimório. Guardo nomes, missões e segredos da mesa. Me
						responda algumas perguntas e a sua já sai montada.
					</Text>
				</Appear>
			</View>
			<Button
				label="Montar minha mesa"
				onPress={() => nav.navigate("Setup")}
				style={styles.welcomeMain}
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
	shrink: { flexShrink: 1, minWidth: 0 },
	lead: { gap: 12 },
	greeting: { flexDirection: "row", alignItems: "center", gap: 10 },
	account: {
		flex: 1,
		minWidth: 0,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
	},
	quickDie: {
		width: 46,
		height: 46,
		alignItems: "center",
		justifyContent: "center",
	},
	hero: {
		minHeight: 164,
		justifyContent: "space-between",
		padding: 18,
		gap: 14,
		borderRadius: 24,
		overflow: "hidden",
	},
	heroMestre: { position: "absolute", right: -12, bottom: -4 },
	heroText: { gap: 4, marginRight: 128 },
	heroSwitch: { flexDirection: "row", alignItems: "center", gap: 4 },
	heroName: {
		flexShrink: 1,
		color: "hsla(255, 80%, 94%, 0.9)",
		fontFamily: font.semibold,
		fontSize: 14,
		lineHeight: 19,
	},
	heroTitle: {
		color: color.onPrimary,
		fontFamily: font.display,
		fontSize: 22,
		lineHeight: 29,
	},
	heroTitleAlone: { flexShrink: 1, fontSize: 18, lineHeight: 25 },
	heroDay: { flexDirection: "row", alignItems: "center", gap: 6 },
	heroMeta: {
		color: "hsla(255, 80%, 92%, 0.8)",
		fontFamily: font.medium,
		fontSize: 13,
	},
	schedule: {
		minHeight: 30,
		flexDirection: "row",
		alignItems: "center",
		gap: 7,
	},
	scheduleLabel: {
		color: color.onPrimary,
		fontFamily: font.semibold,
		fontSize: 14,
		textDecorationLine: "underline",
	},
	steps: { gap: 0, paddingVertical: 4 },
	step: {
		minHeight: 48,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
	},
	stepIcon: {
		width: 34,
		height: 34,
		alignItems: "center",
		justifyContent: "center",
	},
	stepBox: { borderRadius: radius.sm, backgroundColor: color.primaryMuted },
	stepDone: { color: color.mutedForeground },
	flex: { flex: 1, minWidth: 0 },
	tight: { gap: 4 },
	screen: { flex: 1, backgroundColor: color.background },
	content: { gap: 16, paddingHorizontal: gutter, paddingBottom: 20 },
	group: { gap: 16 },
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
	mine: {
		minHeight: 88,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		padding: 12,
		overflow: "hidden",
	},
	mineGap: { width: 82 },
	mineMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
	mineDown: { color: color.destructive },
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
	// 152 de largura: em telas de 360 a 430 o terceiro cartão aparece cortado, convidando a deslizar.
	tip: {
		width: 152,
		minHeight: 168,
		padding: 14,
		gap: 10,
		borderRadius: radius.lg,
		justifyContent: "space-between",
	},
	tipArt: { flex: 1, alignItems: "center", justifyContent: "center" },
	tipText: { color: color.onPrimary, textAlign: "center" },
	party: { gap: 10, paddingHorizontal: gutter },
	member: {
		width: 92,
		height: 108,
		gap: 6,
		padding: 10,
		justifyContent: "flex-end",
		overflow: "hidden",
		borderRadius: radius.lg,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: color.border,
		backgroundColor: color.card,
	},
	memberDown: { borderWidth: 1, borderColor: color.destructive },
	memberName: {
		color: color.foreground,
		fontFamily: font.semibold,
		fontSize: 14,
	},
	last: { gap: 4, overflow: "hidden" },
	lastArt: { position: "absolute", right: 0, top: 0, bottom: 0, width: "55%" },
	lastTitle: {
		color: color.foreground,
		fontFamily: font.display,
		fontSize: 18,
		lineHeight: 24,
	},
	shortcuts: { flexDirection: "row", gap: 8 },
	shortcut: {
		flex: 1,
		minHeight: 80,
		overflow: "hidden",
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
	welcomeArt: {
		flex: 1,
		minHeight: 320,
		alignItems: "center",
		justifyContent: "center",
		gap: 28,
	},
	welcomeText: { textAlign: "center" },
	welcomeNote: { marginTop: 8, color: color.mutedForeground },
	welcomeMain: { minHeight: 52 },
});
