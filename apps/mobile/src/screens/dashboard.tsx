import Ionicons from "@expo/vector-icons/Ionicons";
import { useQueryClient } from "@tanstack/react-query";
import { Image, type ImageSource } from "expo-image";
import { type ReactNode, useState } from "react";
import {
	Alert,
	RefreshControl,
	ScrollView,
	StyleSheet,
	Text,
	useWindowDimensions,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Campaign } from "@/lib/store/types";
import { countdown, dayLabel, nextSession, useCampaignData } from "../agenda";
import { useCampaign } from "../campaign";
import { usePendingInvites } from "../campaign-data";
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
import { PersonRow } from "../person-row";
import { useProfile, useUserId } from "../session";
import { color, font, gutter, radius, text, touch } from "../theme";
import {
	Appear,
	Avatar,
	Button,
	Card,
	Failure,
	IconButton,
	Section,
	Skeleton,
	Touchable,
	usePull,
	useToast,
} from "../ui";
import { kindArt, shortcutArt, systemArt } from "../world-art";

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
			contentContainerStyle={styles.content}
			refreshControl={
				<RefreshControl
					{...pull}
					progressViewOffset={insets.top}
					tintColor={color.foreground}
				/>
			}
			style={styles.screen}
		>
			<Cover campaign={active}>
				<Greeting avatarUrl={profile.photo} userName={profile.name} />
			</Cover>
			<Invites />
			<NextGame campaign={active} />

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
					{featured ? (
						<View>
							<PersonRow character={featured} mine />
							{party.slice(0, 4).map((character) => (
								<PersonRow key={character.id} character={character} />
							))}
							{party.length > 4 ? (
								<Button
									label={`Ver as ${party.length + 1} fichas`}
									onPress={() =>
										nav.navigate("Tabs", { screen: "Personagens" })
									}
									style={styles.more}
									variant="ghost"
								/>
							) : null}
						</View>
					) : null}
					{featured ? null : party.length > 0 ? (
						<Section
							action="Ver todos"
							onAction={() => nav.navigate("Tabs", { screen: "Personagens" })}
							title="Grupo"
						>
							<View>
								{party.slice(0, 6).map((character) => (
									<PersonRow key={character.id} character={character} />
								))}
							</View>
						</Section>
					) : isStaff ? null : (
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
						<View style={styles.last}>
							<Image
								accessible={false}
								contentFit="cover"
								source={kindArt.lore}
								style={styles.lastArt}
							/>
							<View style={[styles.flex, styles.tight]}>
								<Text style={text.small}>
									{["Onde paramos", entitySubtitle("session", last)]
										.filter(Boolean)
										.join(", ")}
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
							</View>
						</View>
					</Touchable>
				</Appear>
			) : null}

			<Appear order={3} style={styles.shortcuts}>
				{canLog ? (
					<Shortcut
						art={shortcutArt.log}
						label="Registrar"
						onPress={() => nav.navigate("Form", { kind: "session" })}
					/>
				) : (
					<Shortcut
						art={kindArt.npc}
						label="NPCs"
						onPress={() => nav.navigate("World", { kind: "npc" })}
					/>
				)}
				<Shortcut
					art={shortcutArt.quests}
					label="Missões"
					onPress={() => nav.navigate("Quests")}
				/>
				<Shortcut
					art={shortcutArt.images}
					label="Imagens"
					onPress={() => nav.navigate("Images")}
				/>
				{library ? (
					<Shortcut
						art={shortcutArt.library}
						label="Biblioteca"
						onPress={() => nav.navigate("Library")}
					/>
				) : (
					<Shortcut
						art={kindArt.item}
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
						<View style={styles.tip}>
							<View style={styles.tipArt}>{tip.art}</View>
							<Text numberOfLines={3} style={[text.strong, styles.tipText]}>
								{tip.title}
							</Text>
						</View>
					</Touchable>
				))}
			</ScrollView>
		</Section>
	);
}

/** Conta à esquerda; busca e um d20 sempre à mão à direita. */
function Greeting({
	userName,
	avatarUrl,
}: {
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
				style={styles.onArt}
			>
				<Avatar name={userName} round size={44} uri={avatarUrl} />
			</Touchable>
			<View style={styles.flex} />
			<View style={styles.onArt}>
				<IconButton
					icon="search"
					label="Buscar na campanha"
					onPress={() => nav.navigate("Search")}
				/>
			</View>
			<Touchable
				accessibilityLabel="Rolar um d20"
				onPress={() => roll({ label: "d20", modifier: 0 })}
				style={[styles.onArt, styles.quickDie]}
			>
				<Die size={28} />
			</Touchable>
		</View>
	);
}

/** A cena da campanha, de borda a borda. Quem está jogando fica por cima. */
function Cover({
	campaign,
	children,
}: {
	campaign: Campaign;
	children: ReactNode;
}) {
	const insets = useSafeAreaInsets();
	const { height } = useWindowDimensions();
	return (
		<View
			style={[
				styles.cover,
				{ height: Math.min(300, height * 0.36), paddingTop: insets.top + 6 },
			]}
		>
			<Image
				accessible={false}
				contentFit="cover"
				source={systemArt(campaign.system)}
				style={StyleSheet.absoluteFill}
				transition={200}
			/>
			{children}
		</View>
	);
}

/** O motivo de abrir o app: qual é a mesa, quando é e como entrar nela. */
function NextGame({ campaign }: { campaign: Campaign }) {
	const nav = useNav();
	const { data } = useCampaignData();
	const now = new Date();
	const day = nextSession(data?.agenda, now);
	const owner = campaign.myRole === "owner";
	return (
		<View style={styles.next}>
			<Touchable
				accessibilityLabel={`Campanha ${campaign.name}. Trocar campanha`}
				hitSlop={{ top: 12, bottom: 6 }}
				onPress={() => nav.navigate("Campaigns")}
				style={styles.switch}
			>
				<Text
					maxFontSizeMultiplier={1.2}
					numberOfLines={2}
					style={day ? styles.campaign : [styles.big, styles.campaignBig]}
				>
					{campaign.name}
				</Text>
				<Ionicons
					name="chevron-expand"
					size={16}
					color={color.mutedForeground}
				/>
			</Touchable>
			{day ? <SessionDay day={day} now={now} owner={owner} /> : null}
			<Button
				label="Abrir a mesa"
				onPress={() => nav.navigate("Table")}
				style={styles.open}
			/>
			{!day && data && owner ? (
				<Button
					icon="calendar-outline"
					label="Marcar a próxima sessão"
					onPress={() => nav.navigate("Schedule")}
					variant="ghost"
				/>
			) : null}
		</View>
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
				style={styles.big}
			>
				{countdown(day, now)}
			</Text>
			<View style={styles.day}>
				<Text maxFontSizeMultiplier={1.2} style={styles.campaign}>
					{dayLabel(day)}
				</Text>
				{owner ? (
					<Ionicons name="pencil" size={13} color={color.mutedForeground} />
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

function Shortcut({
	art,
	label,
	onPress,
}: {
	art: ImageSource;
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
				style={styles.shortcutArt}
			/>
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
	greeting: { flexDirection: "row", alignItems: "center", gap: 10 },
	quickDie: {
		width: touch,
		height: touch,
		alignItems: "center",
		justifyContent: "center",
	},
	onArt: { borderRadius: radius.pill, backgroundColor: color.background },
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
	content: { gap: 24, paddingHorizontal: gutter, paddingBottom: 28 },
	cover: { marginHorizontal: -gutter, paddingHorizontal: gutter },
	next: { gap: 6, marginTop: -4 },
	switch: { flexDirection: "row", alignItems: "center", gap: 4 },
	campaign: {
		flexShrink: 1,
		color: color.mutedForeground,
		fontFamily: font.medium,
		fontSize: 15,
		lineHeight: 21,
	},
	big: {
		color: color.foreground,
		fontFamily: font.bold,
		fontSize: 40,
		lineHeight: 46,
		letterSpacing: -1.6,
	},
	campaignBig: {
		flexShrink: 1,
		fontSize: 30,
		lineHeight: 36,
		letterSpacing: -1,
	},
	day: { flexDirection: "row", alignItems: "center", gap: 6 },
	open: { minHeight: 54, marginTop: 12 },
	more: { marginTop: 12 },
	last: { flexDirection: "row", alignItems: "center", gap: 14 },
	lastArt: { width: 84, height: 84, borderRadius: radius.md },
	lastTitle: {
		color: color.foreground,
		fontFamily: font.bold,
		fontSize: 19,
		lineHeight: 24,
		letterSpacing: -0.4,
	},
	shortcuts: { flexDirection: "row", gap: 10 },
	shortcut: { flex: 1, minWidth: 0, gap: 8 },
	shortcutArt: { width: "100%", aspectRatio: 1, borderRadius: radius.md },
	shortcutLabel: {
		color: color.foreground,
		fontFamily: font.medium,
		fontSize: 13,
	},
	group: { gap: 16 },
	bleed: { marginHorizontal: -gutter },
	// 152 de largura: em telas de 360 a 430 o terceiro cartão aparece cortado, convidando a deslizar.
	tip: {
		backgroundColor: color.elevated,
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
