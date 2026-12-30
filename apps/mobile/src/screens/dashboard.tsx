import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { type ReactNode, useMemo, useState } from "react";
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
import { formatSpeed, speedUnitOf } from "@/core/rules";
import { ordemInitiativeText } from "@/lib/ordem/skills";
import type { Character } from "@/lib/store/types";
import { systemSpeedUnit } from "@/lib/system-attributes";
import { countdown, dayLabel, nextSession, useCampaignData } from "../agenda";
import { useCampaign } from "../campaign";
import { usePendingInvites } from "../campaign-data";
import { classLine, healthMax, sheetNumbers, signed } from "../character";
import { D20 as Die } from "../d20";
import {
	answerInvite,
	useCanCreate,
	useEntities,
	useInvites,
	useItemsById,
	useLibraryEnabled,
	useMembers,
} from "../data";
import { useDice } from "../dice";
import { entitySubtitle, type IconName } from "../entities";
import { useGroupRecords } from "../group-records";
import { Icon } from "../icon";
import { Mascot } from "../mascot";
import { useNav } from "../navigation";
import { PersonRow } from "../person-row";
import { chosenArt } from "../portraits";
import { useProfile, useUserId } from "../session";
import { color, font, gutter, radius, text, titleSize, touch } from "../theme";
import {
	Appear,
	Avatar,
	Button,
	Card,
	Failure,
	HpBar,
	hpTint,
	IconButton,
	Section,
	SkeletonRows,
	Touchable,
	usePull,
	useToast,
} from "../ui";
import { usesMagic } from "./sheet";

export function DashboardScreen() {
	const insets = useSafeAreaInsets();
	const nav = useNav();
	const client = useQueryClient();
	const userId = useUserId();
	const { active, isStaff } = useCampaign();
	const characters = useEntities("character");
	const sessions = useEntities("session");
	const quests = useGroupRecords("quests");
	const library = useLibraryEnabled();
	const canLog = useCanCreate("session");
	const { data } = useCampaignData();
	const pull = usePull(() => client.invalidateQueries());

	if (!active) return <NoCampaign />;

	const featured = isStaff
		? undefined
		: characters.items.find((c) => c.createdBy === userId);
	const party = characters.items.filter((c) => c.id !== featured?.id);
	const open = quests.items.filter((quest) => quest.status === "active");
	const last = sessions.items[0];
	const now = new Date();
	const day = nextSession(data?.agenda, now);
	const owner = active.myRole === "owner";
	return (
		<ScrollView
			contentContainerStyle={[styles.content, { paddingTop: insets.top + 6 }]}
			refreshControl={
				<RefreshControl
					{...pull}
					progressViewOffset={insets.top}
					tintColor={color.foreground}
				/>
			}
			style={styles.screen}
		>
			<TopBar campaign={day || featured ? active.name : undefined} />
			<Invites />

			<Appear key={active.id} style={styles.group}>
				{featured ? (
					<MyCharacter character={featured} />
				) : (
					<Headline day={day} name={active.name} now={now} owner={owner} />
				)}
				<View style={styles.enter}>
					<Button
						label="Abrir a mesa"
						onPress={() => nav.navigate("Table")}
						style={styles.open}
					/>
					{featured && day ? (
						<Text style={[text.small, styles.when]}>
							{`Próxima sessão: ${dayLabel(day)}`}
						</Text>
					) : null}
					{!day && data && owner ? (
						<Button
							icon="calendar-outline"
							label="Marcar a próxima sessão"
							onPress={() => nav.navigate("Schedule")}
							variant="quiet"
						/>
					) : null}
				</View>
			</Appear>

			{featured ? (
				<Appear key={`ficha-${featured.id}`} order={1}>
					<Line
						icon="OwnSword"
						onPress={() =>
							nav.navigate("Sheet", { id: featured.id, tab: "combat" })
						}
						title="Combate"
					/>
					{usesMagic(featured) ? (
						<Line
							icon="OwnMagic"
							onPress={() =>
								nav.navigate("Sheet", { id: featured.id, tab: "magic" })
							}
							title={featured.system === "ordem" ? "Rituais" : "Magias"}
						/>
					) : null}
					<Line
						icon="OwnBag"
						onPress={() =>
							nav.navigate("Sheet", { id: featured.id, tab: "bag" })
						}
						title="Mochila"
					/>
				</Appear>
			) : null}

			{characters.isError && characters.items.length === 0 ? (
				<Failure
					error={characters.error}
					onRetry={() => void characters.refetch()}
				/>
			) : characters.isPending ? (
				<SkeletonRows count={4} />
			) : party.length > 0 ? (
				<Appear key={`grupo-${active.id}`} order={2}>
					<Section
						action={party.length > 4 ? `Ver os ${party.length}` : "Ver todos"}
						onAction={() => nav.navigate("Tabs", { screen: "Personagens" })}
						title="Grupo"
					>
						<View>
							{party.slice(0, 4).map((character) => (
								<PersonRow key={character.id} character={character} />
							))}
						</View>
					</Section>
				</Appear>
			) : isStaff || featured ? null : (
				<Text style={text.small}>
					As fichas do grupo aparecem aqui assim que o mestre as criar.
				</Text>
			)}

			{owner &&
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

			{open.length > 0 ? (
				<Appear key={`missoes-${active.id}`} order={3}>
					<Section
						action={open.length > 3 ? `Ver as ${open.length}` : "Ver todas"}
						onAction={() => nav.navigate("Quests")}
						title="Missões"
					>
						<View>
							{open.slice(0, 3).map((quest) => (
								<Line
									detail={quest.locationName || quest.giverNpcName}
									key={quest.id}
									onPress={() => nav.navigate("QuestForm", { id: quest.id })}
									title={quest.title}
								/>
							))}
						</View>
					</Section>
				</Appear>
			) : null}

			{last ? (
				<Appear key={`sessao-${last.id}`} order={3}>
					<Section
						action={canLog ? "Registrar" : undefined}
						onAction={() => nav.navigate("Form", { kind: "session" })}
						title="Onde paramos"
					>
						<Line
							detail={
								last.cliffhanger ||
								last.summary ||
								entitySubtitle("session", last)
							}
							onPress={() =>
								nav.navigate("Detail", { kind: "session", id: last.id })
							}
							title={last.title || `Sessão ${last.number}`}
						/>
					</Section>
				</Appear>
			) : null}

			<Section title="Mais da campanha">
				<View>
					{open.length === 0 ? (
						<Line
							icon="RpgQuest"
							onPress={() => nav.navigate("Quests")}
							title="Missões e espólio"
						/>
					) : null}
					<Line
						icon="RpgGallery"
						onPress={() => nav.navigate("Images")}
						title="Imagens"
					/>
					{library ? (
						<Line
							icon="RpgLibrary"
							onPress={() => nav.navigate("Library")}
							title="Biblioteca"
						/>
					) : (
						<Line
							icon="RpgChest"
							onPress={() => nav.navigate("World", { kind: "item" })}
							title="Itens"
						/>
					)}
				</View>
			</Section>
		</ScrollView>
	);
}

/** Uma linha que leva a algum lugar. Sem caixa: o que separa é o fio. */
function Line({
	icon,
	title,
	detail,
	onPress,
}: {
	icon?: IconName;
	title: string;
	detail?: string;
	onPress: () => void;
}) {
	return (
		<Touchable
			accessibilityLabel={[title, detail].filter(Boolean).join(", ")}
			onPress={onPress}
			style={styles.line}
		>
			{icon ? (
				<Icon color={color.mutedForeground} name={icon} size={21} />
			) : null}
			<View style={styles.flex}>
				<Text numberOfLines={1} style={text.strong}>
					{title}
				</Text>
				{detail ? (
					<Text numberOfLines={1} style={text.small}>
						{detail}
					</Text>
				) : null}
			</View>
			<Icon color={color.mutedForeground} name="chevron-forward" size={16} />
		</Touchable>
	);
}

/** Quem joga abre o app pela própria ficha: vida, defesa e o resto a um toque. */
function MyCharacter({ character }: { character: Character }) {
	const nav = useNav();
	const items = useItemsById();
	const { stats } = useMemo(
		() => sheetNumbers(character, items),
		[character, items],
	);
	const max = healthMax(character);
	const name = character.characterName || "Sem nome";
	const url = character.imageUrl ?? "";
	const art = /^https?:/.test(url) ? { uri: url } : chosenArt(character);
	const unit = speedUnitOf(character, systemSpeedUnit(character.system));
	return (
		<View style={styles.mine}>
			<Touchable
				accessibilityLabel={`Abrir a ficha de ${name}`}
				onPress={() => nav.navigate("Sheet", { id: character.id })}
				style={styles.who}
			>
				{art ? (
					<Image
						accessible={false}
						contentFit="cover"
						contentPosition="top"
						source={art}
						style={styles.portrait}
						transition={150}
					/>
				) : null}
				<View style={styles.flex}>
					<Text
						accessibilityRole="header"
						maxFontSizeMultiplier={1.2}
						numberOfLines={2}
						style={styles.name}
					>
						{name}
					</Text>
					<Text numberOfLines={2} style={text.small}>
						{classLine(character)}
					</Text>
				</View>
			</Touchable>
			<Touchable
				accessibilityLabel={`Vida: ${character.health} de ${max}. Ajustar`}
				haptic
				onPress={() => nav.navigate("Hp", { id: character.id })}
				style={styles.life}
			>
				<View style={styles.lifeLine}>
					<View style={styles.flex}>
						<Text style={text.label}>Vida</Text>
						<Text
							maxFontSizeMultiplier={1.15}
							style={[styles.hp, { color: hpTint(character.health, max) }]}
						>
							{character.health}
							<Text style={styles.hpMax}>{` / ${max}`}</Text>
						</Text>
					</View>
					<View style={styles.adjust}>
						<Text style={text.strong}>Ajustar</Text>
					</View>
				</View>
				<HpBar current={character.health} height={4} max={max} />
			</Touchable>
			<View style={styles.stats}>
				<Stat label="Defesa" value={String(stats.ac.total)} />
				<Stat
					label="Iniciativa"
					line
					value={
						ordemInitiativeText(character) ?? signed(stats.initiative.total)
					}
				/>
				<Stat
					label="Deslocamento"
					line
					value={formatSpeed(stats.speed.total, unit)}
				/>
			</View>
		</View>
	);
}

function Stat({
	label,
	value,
	line = false,
}: {
	label: string;
	value: string;
	line?: boolean;
}) {
	return (
		<View
			accessibilityLabel={`${label} ${value}`}
			accessible
			style={[styles.stat, line && styles.statLine]}
		>
			<Text maxFontSizeMultiplier={1.1} numberOfLines={1} style={text.label}>
				{label}
			</Text>
			<Text
				adjustsFontSizeToFit
				maxFontSizeMultiplier={1.15}
				numberOfLines={1}
				style={text.number}
			>
				{value}
			</Text>
		</View>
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
			art: <Icon name="RpgMap" size={44} color={color.foreground} />,
			go: () => nav.navigate("Table"),
		},
		canLog
			? {
					title: "Anote a sessão enquanto ela acontece",
					art: (
						<Icon name="create-outline" size={44} color={color.foreground} />
					),
					go: () => nav.navigate("Form", { kind: "session" }),
				}
			: {
					title: "Abra as fichas do grupo",
					art: <Icon name="RpgHero" size={44} color={color.foreground} />,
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

/** Qual campanha, busca, um d20 à mão e a conta. */
function TopBar({ campaign }: { campaign?: string }) {
	const nav = useNav();
	const roll = useDice();
	const profile = useProfile();
	return (
		<View style={styles.top}>
			{campaign ? (
				<Touchable
					accessibilityLabel={`Campanha ${campaign}. Trocar campanha`}
					onPress={() => nav.navigate("Campaigns")}
					style={styles.switch}
				>
					<Text
						maxFontSizeMultiplier={1.2}
						numberOfLines={1}
						style={styles.campaign}
					>
						{campaign}
					</Text>
					<Icon color={color.mutedForeground} name="chevron-expand" size={15} />
				</Touchable>
			) : (
				<View style={styles.flex} />
			)}
			<IconButton
				icon="search"
				label="Buscar na campanha"
				onPress={() => nav.navigate("Search")}
			/>
			<IconButton
				icon="dice"
				label="Rolar um d20"
				onPress={() => roll({ label: "d20", modifier: 0 })}
			/>
			<Touchable
				accessibilityLabel={`Conta de ${profile.name}`}
				onPress={() => nav.navigate("Account")}
				style={styles.account}
			>
				<Avatar name={profile.name} round size={32} uri={profile.photo} />
			</Touchable>
		</View>
	);
}

/** O motivo de abrir o app: quando é a sessão. Sem data, o nome da mesa. */
function Headline({
	name,
	day,
	now,
	owner,
}: {
	name: string;
	day: Date | null;
	now: Date;
	owner: boolean;
}) {
	const nav = useNav();
	const { width } = useWindowDimensions();
	if (!day)
		return (
			<Touchable
				accessibilityLabel={`Campanha ${name}. Trocar campanha`}
				onPress={() => nav.navigate("Campaigns")}
				style={styles.titleLine}
			>
				<Text
					accessibilityRole="header"
					maxFontSizeMultiplier={1.2}
					numberOfLines={3}
					style={[styles.big, styles.shrink, titleSize(name, 32, 3, width)]}
				>
					{name}
				</Text>
				<Icon color={color.mutedForeground} name="chevron-expand" size={18} />
			</Touchable>
		);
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
				<Text maxFontSizeMultiplier={1.2} style={styles.dayText}>
					{`Próxima sessão: ${dayLabel(day)}`}
				</Text>
				{owner ? (
					<Icon color={color.mutedForeground} name="pencil" size={13} />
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
			<View>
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
							<View style={styles.stepIcon}>
								<Icon
									name="checkmark"
									size={18}
									color={color.mutedForeground}
								/>
							</View>
							<Text style={[text.body, styles.stepDone]}>{step.label}</Text>
						</View>
					) : (
						<Touchable key={step.label} onPress={step.go} style={styles.step}>
							<View style={styles.stepIcon}>
								<Icon name={step.icon} size={18} color={color.foreground} />
							</View>
							<Text numberOfLines={1} style={[text.strong, styles.flex]}>
								{step.label}
							</Text>
							<Icon
								name="chevron-forward"
								size={17}
								color={color.mutedForeground}
							/>
						</Touchable>
					),
				)}
			</View>
		</Section>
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
	// Em tela curta, o mascote cede lugar para os três botões caberem.
	const short = useWindowDimensions().height < 700;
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
					<Mascot pose="acenar" size={short ? 200 : 300} />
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
				variant="quiet"
			/>
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	step: {
		minHeight: 54,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	stepIcon: {
		width: 28,
		height: 34,
		alignItems: "center",
		justifyContent: "center",
	},
	stepDone: { color: color.mutedForeground },
	flex: { flex: 1, minWidth: 0 },
	screen: { flex: 1, backgroundColor: color.background },
	content: { gap: 26, paddingHorizontal: gutter, paddingBottom: 28 },
	top: { flexDirection: "row", alignItems: "center", marginBottom: -8 },
	switch: {
		flex: 1,
		minWidth: 0,
		minHeight: touch,
		flexDirection: "row",
		alignItems: "center",
		gap: 4,
	},
	campaign: {
		flexShrink: 1,
		color: color.mutedForeground,
		fontFamily: font.medium,
		fontSize: 15,
	},
	account: {
		width: touch,
		height: touch,
		alignItems: "flex-end",
		justifyContent: "center",
	},
	shrink: { flexShrink: 1 },
	titleLine: { flexDirection: "row", alignItems: "center", gap: 8 },
	big: {
		color: color.foreground,
		fontFamily: font.bold,
		fontSize: 34,
		lineHeight: 41,
		letterSpacing: -1.1,
	},
	day: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
	dayText: {
		color: color.mutedForeground,
		fontFamily: font.regular,
		fontSize: 15,
		lineHeight: 21,
	},
	group: { gap: 18 },
	enter: { gap: 6 },
	open: { minHeight: 52 },
	when: { textAlign: "center", marginTop: 4 },
	line: {
		minHeight: 58,
		paddingVertical: 8,
		flexDirection: "row",
		alignItems: "center",
		gap: 14,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	mine: { gap: 18 },
	who: { flexDirection: "row", alignItems: "center", gap: 14 },
	portrait: { width: 84, height: 84, borderRadius: radius.md },
	name: {
		color: color.foreground,
		fontFamily: font.bold,
		fontSize: 26,
		lineHeight: 31,
		letterSpacing: -0.7,
	},
	life: { gap: 10 },
	lifeLine: { flexDirection: "row", alignItems: "center", gap: 12 },
	hp: {
		fontFamily: font.bold,
		fontSize: 40,
		lineHeight: 47,
		letterSpacing: -1.2,
		fontVariant: ["tabular-nums"],
	},
	hpMax: {
		color: color.mutedForeground,
		fontFamily: font.medium,
		fontSize: 20,
		letterSpacing: 0,
	},
	adjust: {
		minHeight: touch,
		paddingHorizontal: 18,
		justifyContent: "center",
		borderRadius: radius.md,
		backgroundColor: color.elevated,
	},
	stats: { flexDirection: "row" },
	stat: { flex: 1, minWidth: 0, gap: 3 },
	statLine: {
		paddingLeft: 14,
		borderLeftWidth: StyleSheet.hairlineWidth,
		borderLeftColor: color.border,
	},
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
	tipText: { color: color.foreground, textAlign: "center" },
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
