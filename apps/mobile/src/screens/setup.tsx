import Ionicons from "@expo/vector-icons/Ionicons";
import { usePreventRemove } from "@react-navigation/native";
import { Image, type ImageSource } from "expo-image";
import { type ReactNode, useState } from "react";
import {
	KeyboardAvoidingView,
	Platform,
	ScrollView,
	Share,
	StyleSheet,
	Text,
	View,
} from "react-native";
import Animated, {
	useAnimatedStyle,
	useDerivedValue,
	useReducedMotion,
	withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RPG_SYSTEMS, type RpgSystem } from "@/lib/store/types";
import {
	type Agenda,
	dayLabel,
	hourLabel,
	isoDay,
	nextSession,
	upcoming,
	useCampaignData,
	weekdays,
} from "../agenda";
import { useCampaignActions, useOwnedWorlds } from "../campaign-data";
import { RollableD20 } from "../d20";
import { fold, type IconName } from "../entities";
import { SwitchField, TextField } from "../fields";
import { Icon } from "../icon";
import { Mascot } from "../mascot";
import { useNav } from "../navigation";
import { useProfile } from "../session";
import { taglines } from "../taglines";
import { color, font, gutter, radius, text, touch } from "../theme";
import {
	Appear,
	Button,
	IconButton,
	SearchField,
	SheetFrame,
	Touchable,
	useToast,
} from "../ui";
import { systemArt } from "../world-art";

type Step = "role" | "invite" | "system" | "world" | "campaign" | "when";

/** Os mais jogados primeiro; a busca alcança todos. */
const popular = [
	"dnd5e",
	"dnd2024",
	"tormenta20",
	"ordem",
	"coc",
	"vampire",
	"generic",
];
const modern = [
	"ordem",
	"coc",
	"vampire",
	"cyberpunkred",
	"fallout2d20",
	"contosloop",
	"hogwarts",
];

const names = {
	world: {
		fantasy: [
			"Valdória",
			"Costa de Vidro",
			"Terras de Ambrel",
			"Nove Coroas",
			"Vale de Ysgar",
			"Mar das Cinzas",
			"Ermos de Tharn",
			"Alta Meridiana",
			"Nhandara",
			"Sertão de Ferro",
		],
		modern: [
			"Porto Sombrio",
			"São Lázaro",
			"Distrito Nove",
			"Serra do Silêncio",
			"Nova Alvorada",
			"Baía dos Ausentes",
		],
	},
	campaign: {
		fantasy: [
			"O Farol Apagado",
			"A Última Vigília",
			"O Rei sem Nome",
			"Sangue na Neve",
			"O Pacto de Ferro",
			"A Coroa Afundada",
			"Onde Dormem os Dragões",
			"Dívida com o Dragão",
			"Sete Chaves de Sal",
			"A Última Caravana",
		],
		modern: [
			"O Andar que Não Existe",
			"Ligação às Três",
			"O Caso Amaral",
			"Estática",
			"A Casa do Fim da Rua",
			"Ninguém Saiu do Túnel",
		],
	},
};

function draw(list: readonly string[], current: string): string {
	const others = list.filter((name) => name !== current);
	return others[Math.floor(Math.random() * others.length)] ?? current;
}

function rollLine(value: number): string {
	if (value === 20) return "Acerto crítico! Guarde essa sorte para o chefe.";
	if (value === 1) return "Falha crítica. Toda boa história começa assim.";
	if (value >= 15) return "Os deuses do dado gostaram de você.";
	if (value >= 10) return "Passa no teste. Às vezes é só disso que se precisa.";
	return "Podia ser pior. Podia ser 1.";
}

/** Primeira mesa: uma pergunta por tela, e no fim a campanha já existe. */
export function SetupScreen() {
	const nav = useNav();
	const toast = useToast();
	const insets = useSafeAreaInsets();
	const profile = useProfile();
	const worlds = useOwnedWorlds();
	const { create } = useCampaignActions();
	const { save } = useCampaignData();
	const [step, setStep] = useState<Step>("role");
	const [role, setRole] = useState<"master" | "player" | null>(null);
	const [system, setSystem] = useState<RpgSystem | null>(null);
	const [world, setWorld] = useState("");
	const [campaign, setCampaign] = useState("");
	const [agenda, setAgenda] = useState<Agenda | null>(null);
	const [loose, setLoose] = useState(false);
	const [busy, setBusy] = useState(false);
	const [phase, setPhase] = useState<"questions" | "built" | "roll">(
		"questions",
	);
	const [rolled, setRolled] = useState<number | null>(null);

	// O plano grátis tem um mundo só: se ele já existe, a campanha nasce nele.
	const existing = worlds.data?.[0];
	const steps: Step[] = [
		"role",
		...(role === "player" ? (["invite"] as const) : []),
		"system",
		...(existing ? [] : (["world"] as const)),
		"campaign",
		"when",
	];
	const index = steps.indexOf(step);
	const worldName = existing?.name ?? world.trim();
	const firstName = profile.name.split(" ")[0] ?? "";
	const flavor = system && modern.includes(system) ? "modern" : "fantasy";

	const back = () => {
		const previous = steps[index - 1];
		if (previous) setStep(previous);
		else nav.goBack();
	};
	const next = () => {
		const following = steps[index + 1];
		if (following) setStep(following);
	};
	// O voltar do aparelho anda uma pergunta, em vez de jogar tudo fora.
	usePreventRemove(phase === "questions" && (index > 0 || busy), ({ data }) => {
		if (!["GO_BACK", "POP"].includes(data.action.type))
			nav.dispatch(data.action);
		else if (!busy) back();
	});

	async function build() {
		if (!system) return;
		setBusy(true);
		try {
			const creation = create({
				name: campaign,
				description: "",
				system,
				world: existing ? { id: existing.id } : { name: world },
				data: agenda ? { agenda } : {},
			});
			// Numa rede rápida a tela de montagem só piscaria.
			await Promise.all([
				creation,
				new Promise((done) => setTimeout(done, 1100)),
			]);
			setPhase("built");
		} catch (error) {
			toast.fail(error);
		} finally {
			setBusy(false);
		}
	}

	const enter = () => nav.popTo("Tabs", { screen: "Painel" });

	if (busy)
		return (
			<View style={[styles.screen, styles.stage]}>
				<Mascot pose="preparar" size={280} />
				<Text accessibilityLiveRegion="polite" style={text.title}>
					Montando sua mesa…
				</Text>
			</View>
		);

	if (phase !== "questions") {
		const day = nextSession(agenda, new Date());
		return (
			<View
				style={[
					styles.screen,
					styles.finale,
					{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 },
				]}
			>
				{phase === "built" ? (
					<View key="built" style={styles.stage}>
						<Appear>
							<Mascot pose="celebrar" size={280} />
						</Appear>
						<Appear order={2}>
							<Text
								accessibilityRole="header"
								style={[text.title, styles.center]}
							>
								Sua mesa está pronta
							</Text>
						</Appear>
						<View style={styles.lines}>
							{[
								`A história se passa em ${worldName}`,
								`${campaign.trim()} começou`,
								day ? `Sessão marcada: ${dayLabel(day)}` : "Sem dia fixo",
							].map((line, order) => (
								<Appear key={line} order={4 + order * 2} style={styles.line}>
									<Ionicons name="checkmark" size={20} color={color.primary} />
									<Text numberOfLines={2} style={[text.body, styles.flex]}>
										{line}
									</Text>
								</Appear>
							))}
						</View>
					</View>
				) : (
					<View key="roll" style={styles.stage}>
						<View accessibilityLiveRegion="polite" style={styles.rollText}>
							<Appear key={rolled ?? "antes"}>
								<Text
									accessibilityRole="header"
									style={[text.title, styles.center]}
								>
									{rolled ? `Deu ${rolled}` : "Role o primeiro d20"}
								</Text>
								<Text style={[text.body, styles.center, styles.quiet]}>
									{rolled
										? rollLine(rolled)
										: "Toque no dado para abrir a campanha."}
								</Text>
							</Appear>
						</View>
						<RollableD20
							onRoll={(value) => {
								setRolled(value);
								// É só lembrança: se não gravar, a mesa abre do mesmo jeito.
								void save({ firstRoll: value }).catch(() => {});
							}}
							size={230}
							value={rolled}
						/>
					</View>
				)}
				{phase === "built" ? (
					<Button
						label="Rolar o primeiro d20"
						onPress={() => setPhase("roll")}
						style={styles.main}
					/>
				) : rolled ? (
					<Button
						label="Entrar na campanha"
						onPress={enter}
						style={styles.main}
					/>
				) : (
					<Button
						label="Pular"
						onPress={enter}
						style={[styles.main, styles.clear]}
						variant="ghost"
					/>
				)}
			</View>
		);
	}

	const pages: Record<
		Step,
		{ ask: string; ready: boolean; label?: string; body: ReactNode }
	> = {
		role: {
			ask: `${firstName ? `Oi, ${firstName}! ` : ""}De que lado do escudo você fica?`,
			ready: role !== null,
			body: (
				<>
					<Option
						detail="Preparo a história e conduzo a mesa"
						icon="eye-outline"
						label="Eu mestro"
						onPress={() => setRole("master")}
						selected={role === "master"}
					/>
					<Option
						detail="Entro na mesa de outra pessoa"
						icon="person-outline"
						label="Eu jogo"
						onPress={() => setRole("player")}
						selected={role === "player"}
					/>
				</>
			),
		},
		invite: {
			ask: "Quem convida é o mestre. Peça para ele usar este e-mail:",
			ready: true,
			label: "Prefiro montar a minha mesa",
			body: (
				<>
					<View style={styles.email}>
						<Text selectable numberOfLines={2} style={text.strong}>
							{profile.email}
						</Text>
					</View>
					<Button
						icon="share-outline"
						label="Pedir o convite"
						onPress={() =>
							void Share.share({
								message: `Me convida para a mesa no Arkhiveon? Minha conta é ${profile.email}`,
							})
						}
					/>
					<Button
						icon="link-outline"
						label="Já tenho o link"
						onPress={() => nav.navigate("JoinCampaign")}
						variant="soft"
					/>
					<Text style={text.small}>
						O convite aparece no Painel assim que ele enviar.
					</Text>
				</>
			),
		},
		system: {
			ask:
				role === "master"
					? "Colega de profissão! Qual sistema você mestra?"
					: "Qual sistema vocês jogam?",
			ready: system !== null,
			body: <SystemList onChange={setSystem} value={system} />,
		},
		world: {
			ask: "Como se chama o mundo onde tudo acontece?",
			ready: world.trim() !== "",
			body: (
				<NameStep
					hint="NPCs, lugares e lendas ficam guardados no mundo."
					label="Nome do mundo"
					onChange={setWorld}
					onDraw={() => setWorld(draw(names.world[flavor], world))}
					onSubmit={next}
					value={world}
				/>
			),
		},
		campaign: {
			ask: `E qual história vai se passar em ${worldName}?`,
			ready: campaign.trim() !== "",
			body: (
				<NameStep
					hint="Dá para mudar depois."
					label="Nome da campanha"
					onChange={setCampaign}
					onDraw={() => setCampaign(draw(names.campaign[flavor], campaign))}
					onSubmit={next}
					value={campaign}
				/>
			),
		},
		when: {
			ask: "Última! Quando vocês costumam jogar?",
			ready: agenda !== null || loose,
			label: "Montar minha mesa",
			body: (
				<>
					<DayTime
						onChange={(value) => {
							setAgenda(value);
							setLoose(false);
						}}
						value={agenda}
					/>
					<Option
						detail="Marcamos quando dá"
						icon="calendar-clear-outline"
						label="Não temos dia fixo"
						onPress={() => {
							setAgenda(null);
							setLoose(true);
						}}
						selected={loose}
					/>
				</>
			),
		},
	};
	const page = pages[step];
	return (
		<KeyboardAvoidingView
			behavior={Platform.OS === "ios" ? "padding" : "height"}
			style={styles.screen}
		>
			<View style={[styles.top, { paddingTop: insets.top + 6 }]}>
				<IconButton
					icon={index === 0 ? "close" : "chevron-back"}
					label={index === 0 ? "Fechar" : "Pergunta anterior"}
					onPress={back}
				/>
				<Progress of={steps.length} step={index + 1} />
			</View>
			<Guide says={page.ask} />
			<ScrollView
				key={step}
				contentContainerStyle={styles.body}
				keyboardDismissMode="interactive"
				keyboardShouldPersistTaps="handled"
				style={styles.flex}
			>
				<Slide>{page.body}</Slide>
			</ScrollView>
			<View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
				<Button
					disabled={!page.ready || worlds.isPending}
					label={page.label ?? "Continuar"}
					onPress={step === "when" ? () => void build() : next}
					style={styles.main}
					variant={step === "invite" ? "ghost" : "primary"}
				/>
			</View>
		</KeyboardAvoidingView>
	);
}

function Progress({ step, of }: { step: number; of: number }) {
	const filled = useDerivedValue(() =>
		withTiming(step / of, { duration: 320 }),
	);
	const fill = useAnimatedStyle(() => ({ width: `${filled.value * 100}%` }));
	return (
		<View
			accessibilityLabel={`Pergunta ${step} de ${of}`}
			accessibilityRole="progressbar"
			accessible
			style={styles.track}
		>
			<Animated.View style={[styles.fill, fill]} />
		</View>
	);
}

/** O Grimório faz as perguntas. */
function Guide({ says }: { says: string }) {
	return (
		<View style={styles.guide}>
			<Mascot pose="perguntar" size={96} />
			<View style={styles.bubble}>
				<View style={styles.bubbleTip} />
				<Appear key={says}>
					<Text
						accessibilityLiveRegion="polite"
						accessibilityRole="header"
						maxFontSizeMultiplier={1.3}
						style={styles.says}
					>
						{says}
					</Text>
				</Appear>
			</View>
		</View>
	);
}

const slide = {
	from: { opacity: 0.35, transform: [{ translateX: 36 }] },
	to: { opacity: 1, transform: [{ translateX: 0 }] },
};

function Slide({ children }: { children: ReactNode }) {
	const still = useReducedMotion();
	return (
		<Animated.View
			style={[
				styles.page,
				!still && {
					animationName: slide,
					animationDuration: 280,
					animationFillMode: "backwards",
					animationTimingFunction: "ease-out",
				},
			]}
		>
			{children}
		</Animated.View>
	);
}

function Option({
	label,
	detail,
	icon,
	art,
	selected,
	onPress,
}: {
	label: string;
	detail?: string;
	icon?: IconName;
	art?: ImageSource;
	selected: boolean;
	onPress: () => void;
}) {
	return (
		<Touchable
			accessibilityLabel={detail ? `${label}. ${detail}` : label}
			accessibilityRole="radio"
			accessibilityState={{ selected }}
			haptic
			onPress={onPress}
			style={[styles.option, selected && styles.optionOn]}
		>
			{icon ? (
				<Icon
					name={icon}
					size={21}
					color={selected ? color.primary : color.mutedForeground}
				/>
			) : null}
			{art ? (
				<Image
					accessible={false}
					contentFit="cover"
					source={art}
					style={styles.optionArt}
				/>
			) : null}
			<View style={styles.flex}>
				<Text numberOfLines={1} style={text.strong}>
					{label}
				</Text>
				{detail ? <Text style={text.small}>{detail}</Text> : null}
			</View>
			<Ionicons
				name={selected ? "checkmark-circle" : "ellipse-outline"}
				size={23}
				color={selected ? color.primary : color.mutedForeground}
			/>
		</Touchable>
	);
}

function SystemList({
	value,
	onChange,
}: {
	value: string | null;
	onChange: (value: RpgSystem) => void;
}) {
	const [search, setSearch] = useState("");
	const wanted = fold(search.trim());
	const shown = wanted
		? RPG_SYSTEMS.filter((system) =>
				fold(`${system.label} ${taglines[system.value] ?? ""}`).includes(
					wanted,
				),
			)
		: popular.flatMap(
				(id) => RPG_SYSTEMS.find((system) => system.value === id) ?? [],
			);
	// O escolhido na busca continua à vista depois de limpar o texto.
	const chosen = RPG_SYSTEMS.find((system) => system.value === value);
	const list =
		chosen && !wanted && !shown.includes(chosen) ? [chosen, ...shown] : shown;
	return (
		<>
			<SearchField
				onChange={setSearch}
				placeholder="Buscar entre todos os sistemas"
				value={search}
			/>
			{list.map((system) => (
				<Option
					key={system.value}
					art={systemArt(system.value)}
					detail={taglines[system.value]}
					label={system.label}
					onPress={() => onChange(system.value)}
					selected={system.value === value}
				/>
			))}
			{list.length === 0 ? (
				<Text style={text.small}>
					Nenhum sistema com esse nome. Escolha o mais próximo: dá para trocar
					depois.
				</Text>
			) : null}
		</>
	);
}

function NameStep({
	label,
	value,
	hint,
	onChange,
	onDraw,
	onSubmit,
}: {
	label: string;
	value: string;
	hint: string;
	onChange: (value: string) => void;
	onDraw: () => void;
	onSubmit: () => void;
}) {
	return (
		<>
			<TextField
				autoFocus
				label={label}
				maxLength={120}
				onChange={onChange}
				onSubmitEditing={() => {
					if (value.trim()) onSubmit();
				}}
				returnKeyType="next"
				submitBehavior="submit"
				value={value}
			/>
			<View style={styles.drawRow}>
				<Text style={[text.small, styles.flex]}>{hint}</Text>
				<Button
					icon="dice-outline"
					label="Sortear"
					onPress={onDraw}
					variant="soft"
				/>
			</View>
		</>
	);
}

const hours = [
	"10:00",
	"14:00",
	"16:00",
	"18:00",
	"19:00",
	"20:00",
	"21:00",
	"22:00",
];

/** Dia e horário em dois toques. Escolher o dia já sugere 20h. */
function DayTime({
	value,
	onChange,
}: {
	value: Agenda | null;
	onChange: (value: { weekday: number; time: string }) => void;
}) {
	const weekday = value
		? "weekday" in value
			? value.weekday
			: new Date(`${value.date}T${value.time}:00`).getDay()
		: null;
	return (
		<>
			<Text style={text.label}>Dia da semana</Text>
			<View style={styles.grid}>
				{weekdays.map((day, index) => (
					<Cell
						key={day}
						label={day.slice(0, 3)}
						name={day}
						onPress={() =>
							onChange({ weekday: index, time: value?.time ?? "20:00" })
						}
						selected={weekday === index}
						width="12%"
					/>
				))}
			</View>
			<Text style={text.label}>Horário</Text>
			<View style={styles.grid}>
				{hours.map((hour) => (
					<Cell
						key={hour}
						disabled={weekday === null}
						label={hourLabel(hour)}
						name={hourLabel(hour)}
						onPress={() =>
							weekday !== null && onChange({ weekday, time: hour })
						}
						selected={value?.time === hour}
						width="22%"
					/>
				))}
			</View>
		</>
	);
}

function Cell({
	label,
	name,
	selected,
	disabled,
	width,
	onPress,
}: {
	label: string;
	name: string;
	selected: boolean;
	disabled?: boolean;
	width: "12%" | "22%";
	onPress: () => void;
}) {
	return (
		<Touchable
			accessibilityLabel={name}
			accessibilityRole="radio"
			accessibilityState={{ selected, disabled }}
			disabled={disabled}
			haptic
			onPress={onPress}
			style={[styles.cell, { flexBasis: width }, selected && styles.optionOn]}
		>
			<Text
				maxFontSizeMultiplier={1.1}
				numberOfLines={1}
				style={[styles.cellLabel, selected && styles.cellLabelOn]}
			>
				{label}
			</Text>
		</Touchable>
	);
}

/** Marcar, mudar ou tirar a próxima sessão, direto do Painel. */
export function ScheduleScreen() {
	const nav = useNav();
	const toast = useToast();
	const { data, save } = useCampaignData();
	const [draft, setDraft] = useState<Agenda | null>(data?.agenda ?? null);
	const [weekly, setWeekly] = useState(
		!data?.agenda || "weekday" in data.agenda,
	);
	const [busy, setBusy] = useState(false);

	async function write(agenda: Agenda | null) {
		setBusy(true);
		try {
			await save({ agenda });
			nav.goBack();
		} catch (error) {
			toast.fail(error);
			setBusy(false);
		}
	}

	const weekday = draft
		? "weekday" in draft
			? draft.weekday
			: new Date(`${draft.date}T${draft.time}:00`).getDay()
		: null;
	const day =
		draft && weekday !== null
			? upcoming(weekday, draft.time, new Date())
			: null;
	return (
		<SheetFrame title="Próxima sessão">
			<DayTime onChange={setDraft} value={draft} />
			<SwitchField
				hint={day ? `A próxima é ${dayLabel(day)}` : undefined}
				label="Toda semana"
				onChange={setWeekly}
				value={weekly}
			/>
			<View style={styles.scheduleActions}>
				{data?.agenda ? (
					<Button
						disabled={busy}
						label="Desmarcar"
						onPress={() => void write(null)}
						variant="ghost"
					/>
				) : null}
				<Button
					busy={busy}
					disabled={!day}
					label="Marcar sessão"
					onPress={() => {
						if (!draft || !day || weekday === null) return;
						void write(
							weekly
								? { weekday, time: draft.time }
								: { date: isoDay(day), time: draft.time },
						);
					}}
					style={styles.flex}
				/>
			</View>
		</SheetFrame>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	screen: { flex: 1, backgroundColor: color.background },
	top: {
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		paddingLeft: 6,
		paddingRight: gutter + 4,
	},
	track: {
		flex: 1,
		height: 8,
		overflow: "hidden",
		borderRadius: 4,
		backgroundColor: color.muted,
	},
	fill: { height: 8, borderRadius: 4, backgroundColor: color.primary },
	guide: {
		minHeight: 88,
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		paddingLeft: 6,
		paddingRight: gutter,
		paddingVertical: 8,
	},
	bubble: {
		flex: 1,
		paddingHorizontal: 16,
		paddingVertical: 13,
		borderRadius: radius.lg,
		backgroundColor: color.elevated,
	},
	bubbleTip: {
		position: "absolute",
		left: -5,
		top: "50%",
		marginTop: -7,
		width: 14,
		height: 14,
		backgroundColor: color.elevated,
		transform: [{ rotate: "45deg" }],
	},
	says: {
		color: color.foreground,
		fontFamily: font.semibold,
		fontSize: 16,
		lineHeight: 22,
	},
	body: { paddingHorizontal: gutter, paddingTop: 6, paddingBottom: 12 },
	page: { gap: 10 },
	footer: { paddingHorizontal: gutter, paddingTop: 8 },
	main: { minHeight: 52, alignSelf: "stretch" },
	clear: { backgroundColor: "transparent" },
	option: {
		minHeight: 52,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingHorizontal: 14,
		paddingVertical: 9,
		borderRadius: radius.md,
		borderWidth: 1,
		borderColor: color.border,
		backgroundColor: color.card,
	},
	optionArt: { width: 56, height: 46, borderRadius: radius.sm },
	optionOn: {
		borderColor: color.primary,
		backgroundColor: color.primaryMuted,
	},
	email: {
		padding: 16,
		alignItems: "center",
		borderRadius: radius.md,
		backgroundColor: color.card,
	},
	drawRow: { flexDirection: "row", alignItems: "center", gap: 12 },
	grid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
	cell: {
		flexGrow: 1,
		minHeight: touch + 2,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: radius.md,
		borderWidth: 1,
		borderColor: color.border,
		backgroundColor: color.card,
	},
	cellLabel: {
		color: color.foreground,
		fontFamily: font.medium,
		fontSize: 14,
	},
	cellLabelOn: { color: color.primary, fontFamily: font.semibold },
	finale: { paddingHorizontal: gutter + 4 },
	stage: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		gap: 26,
	},
	center: { textAlign: "center" },
	quiet: { marginTop: 8, color: color.mutedForeground },
	lines: { alignSelf: "stretch", gap: 12, paddingHorizontal: 20 },
	line: { flexDirection: "row", alignItems: "center", gap: 12 },
	rollText: { minHeight: 96, justifyContent: "flex-end" },
	scheduleActions: { flexDirection: "row", gap: 10 },
});
