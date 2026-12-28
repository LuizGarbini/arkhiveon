import {
	ArrowRight,
	ArrowUpRight,
	Check,
	Compass,
	Heart,
	History,
	Minus,
	PanelLeft,
	Pencil,
	Plus,
	RotateCcw,
	Search,
} from "lucide-react";
import {
	type ComponentType,
	type ReactNode,
	type SVGProps,
	useDeferredValue,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	RpgBanner,
	RpgChest,
	RpgDashboard,
	RpgHero,
	RpgMap,
	RpgParty,
	RpgQuest,
	RpgSession,
	RpgTome,
} from "@/components/icons/rpg-icons";
import { cn } from "@/lib/utils";
import {
	DEMO_PARTY,
	DEMO_QUESTS,
	DEMO_SESSIONS,
	DEMO_WORLD,
	type DemoHero,
	type DemoQuest,
	type DemoSession,
	type DemoWorldKey,
} from "./landing-demo-data";

/**
 * Demonstração interativa do Arkhiveon no hero da landing: a janela do app
 * com menu lateral, barra do topo e telas de verdade (painel, grupo, missões,
 * sessões e o mundo). Usa as mesmas classes da dashboard real. O estado vive
 * só em memória: nada é salvo e recarregar a página volta ao início.
 */

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

type View = "dashboard" | "characters" | "quests" | "sessions" | DemoWorldKey;

const WORLD_META: Record<
	DemoWorldKey,
	{ title: string; short: string; Icon: Icon; empty: string }
> = {
	npcs: {
		title: "NPCs & Criaturas",
		short: "NPCs",
		Icon: RpgParty,
		empty: "Nenhum NPC",
	},
	factions: {
		title: "Facções & Casas",
		short: "Facções",
		Icon: RpgBanner,
		empty: "Nenhuma facção",
	},
	items: {
		title: "Itens",
		short: "Itens",
		Icon: RpgChest,
		empty: "Nenhum item",
	},
	locations: {
		title: "Locais & Mapas",
		short: "Locais",
		Icon: RpgMap,
		empty: "Nenhum local",
	},
	lore: {
		title: "Lore & Conhecimento",
		short: "Lore",
		Icon: RpgTome,
		empty: "Nenhum registro",
	},
};

const NAV: {
	group: string;
	items: { view: View; label: string; Icon: Icon }[];
}[] = [
	{
		group: "Mesa",
		items: [
			{ view: "dashboard", label: "Dashboard", Icon: RpgDashboard },
			{ view: "characters", label: "Personagens", Icon: RpgHero },
			{ view: "quests", label: "Missões", Icon: RpgQuest },
			{ view: "sessions", label: "Sessões", Icon: RpgSession },
		],
	},
	{
		group: "Mundo",
		items: (Object.keys(WORLD_META) as DemoWorldKey[]).map((key) => ({
			view: key,
			label: WORLD_META[key].short,
			Icon: WORLD_META[key].Icon,
		})),
	},
];

const VIEW_TITLE: Record<View, string> = {
	dashboard: "Dashboard",
	characters: "Personagens",
	quests: "Missões",
	sessions: "Sessões",
	npcs: WORLD_META.npcs.title,
	factions: WORLD_META.factions.title,
	items: WORLD_META.items.title,
	locations: WORLD_META.locations.title,
	lore: WORLD_META.lore.title,
};

const VIEW_ICON: Record<View, Icon> = {
	dashboard: RpgDashboard,
	characters: RpgHero,
	quests: RpgQuest,
	sessions: RpgSession,
	npcs: WORLD_META.npcs.Icon,
	factions: WORLD_META.factions.Icon,
	items: WORLD_META.items.Icon,
	locations: WORLD_META.locations.Icon,
	lore: WORLD_META.lore.Icon,
};

const PANEL =
	"flex min-w-0 flex-col gap-3 rounded-2xl border border-border/70 bg-card p-4 sm:p-5";
const LINK =
	"inline-flex min-h-[32px] items-center gap-1 rounded-md text-xs font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const ROW_BUTTON =
	"rounded-lg text-left transition-colors duration-150 hover:bg-surface-2/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const SMALL_BUTTON =
	"inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-surface-2 px-3 text-xs font-semibold text-foreground transition-colors duration-150 hover:bg-surface-2/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40";

function hpPercent(hero: DemoHero) {
	return Math.round((hero.hp / hero.max) * 100);
}

function HpBar({ hero }: { hero: DemoHero }) {
	const pct = hpPercent(hero);
	const low = pct <= 30;
	return (
		<div className="flex items-center gap-2.5">
			<span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
				<span
					className={cn(
						"block h-full rounded-full transition-[width] duration-300",
						low ? "bg-rose-500" : "bg-foreground/60",
					)}
					style={{ width: `${pct}%` }}
				/>
			</span>
			<span
				className={cn(
					"min-w-[40px] text-right text-[11px] tabular-nums",
					low ? "font-semibold text-rose-400" : "font-medium text-foreground",
				)}
			>
				{hero.hp}/{hero.max}
			</span>
		</div>
	);
}

function HeroAvatar({ name }: { name: string }) {
	return (
		<span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-2 text-xs font-semibold text-muted-foreground">
			{name.charAt(0)}
		</span>
	);
}

function SectionHeader({
	title,
	Icon,
	children,
}: {
	title: ReactNode;
	Icon?: Icon;
	children?: ReactNode;
}) {
	return (
		<div className="flex items-center justify-between gap-3 border-b border-border/60 pb-3">
			<p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-foreground">
				{Icon ? (
					<Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
				) : null}
				<span className="min-w-0 truncate">{title}</span>
			</p>
			{children ? (
				<span className="flex shrink-0 items-center gap-3">{children}</span>
			) : null}
		</div>
	);
}

function ViewHeader({
	title,
	description,
	action,
}: {
	title: string;
	description: string;
	action?: ReactNode;
}) {
	return (
		<div className="flex flex-wrap items-end justify-between gap-3">
			<div className="min-w-0">
				<h3 className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-foreground">
					{title}
				</h3>
				<p className="mt-1 text-[13px] text-muted-foreground">{description}</p>
			</div>
			{action}
		</div>
	);
}

/* ── Telas ─────────────────────────────────────────────────────────── */

function DashboardView({
	party,
	quests,
	sessions,
	go,
	onRegisterSession,
}: {
	party: DemoHero[];
	quests: DemoQuest[];
	sessions: DemoSession[];
	go: (view: View) => void;
	onRegisterSession: () => void;
}) {
	const active = quests.filter((q) => !q.done);
	const latest = sessions.find((s) => !s.draft) ?? sessions[0];
	const stats: {
		label: string;
		note: string;
		count: number;
		Icon: Icon;
		view: View;
	}[] = [
		{
			label: "Personagens",
			note: "Fichas ativas",
			count: party.length,
			Icon: RpgHero,
			view: "characters",
		},
		{
			label: "Sessões",
			note: "Crônicas",
			count: sessions.length,
			Icon: RpgSession,
			view: "sessions",
		},
		{
			label: "Missões",
			note: "Objetivos",
			count: quests.length,
			Icon: RpgQuest,
			view: "quests",
		},
		{
			label: "Itens",
			note: "Tesouros",
			count: DEMO_WORLD.items.length,
			Icon: RpgChest,
			view: "items",
		},
	];
	const grimoire: { label: string; count: number; Icon: Icon; view: View }[] = [
		{
			label: "Personagens",
			count: party.length,
			Icon: RpgHero,
			view: "characters",
		},
		{
			label: "NPCs & Criaturas",
			count: DEMO_WORLD.npcs.length,
			Icon: RpgParty,
			view: "npcs",
		},
		{
			label: "Sessões & Diários",
			count: sessions.length,
			Icon: RpgSession,
			view: "sessions",
		},
		{
			label: "Missões & Objetivos",
			count: quests.length,
			Icon: RpgQuest,
			view: "quests",
		},
		{
			label: "Itens",
			count: DEMO_WORLD.items.length,
			Icon: RpgChest,
			view: "items",
		},
		{
			label: "Locais & Mapas",
			count: DEMO_WORLD.locations.length,
			Icon: RpgMap,
			view: "locations",
		},
		{
			label: "Lore & Conhecimento",
			count: DEMO_WORLD.lore.length,
			Icon: RpgTome,
			view: "lore",
		},
		{
			label: "Facções & Casas",
			count: DEMO_WORLD.factions.length,
			Icon: RpgBanner,
			view: "factions",
		},
	];

	return (
		<div className="flex flex-col gap-3 sm:gap-4">
			{/* Faixa da mesa de jogo, como no topo da dashboard real. */}
			<div className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card p-2.5 sm:p-3 sm:px-4">
				<div className="flex min-w-0 items-center gap-3">
					<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-2 text-muted-foreground">
						<Compass className="h-4 w-4" />
					</span>
					<div className="min-w-0">
						<p className="font-display text-[13px] font-bold text-foreground">
							Mesa de jogo
						</p>
						<p className="truncate text-xs text-muted-foreground">
							Cena atual: Biblioteca Submersa
						</p>
					</div>
				</div>
				<button
					type="button"
					onClick={() => go("locations")}
					className={SMALL_BUTTON}
				>
					<span className="whitespace-nowrap">Entrar na mesa</span>
					<ArrowRight className="h-3.5 w-3.5 shrink-0" />
				</button>
			</div>

			{/* Hero: nome da mesa, ação principal e os quatro números. */}
			<div className="relative overflow-hidden rounded-[1.5rem] border border-white/10 bg-[linear-gradient(120deg,var(--dashboard-deep)_0%,color-mix(in_oklch,var(--primary)_38%,var(--dashboard-deep))_48%,var(--dashboard-deep)_100%)] p-4 sm:p-7">
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-0 bg-gradient-to-br from-black/45 via-black/10 to-black/40"
				/>
				<div className="relative grid gap-4 sm:gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(260px,0.7fr)] xl:items-center">
					<div className="min-w-0">
						<h3 className="font-display text-[22px] font-bold leading-[1.1] tracking-tight text-white sm:text-[34px]">
							Crônicas de Vellmora
						</h3>
						<p className="mt-2 line-clamp-2 max-w-[46ch] text-xs leading-relaxed text-white/80 sm:line-clamp-none sm:text-[13px]">
							Um selo antigo se partiu sob a cidade, e cada fragmento desperta
							algo que deveria continuar dormindo.
						</p>
						<button
							type="button"
							onClick={onRegisterSession}
							className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 impact-fill rounded-xl px-3.5 text-[13px] font-semibold transition-transform duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
						>
							<Plus className="h-3.5 w-3.5" />
							Registrar Sessão
						</button>
					</div>
					<div className="grid grid-cols-2 gap-2 sm:gap-2.5">
						{stats.map(({ label, note, count, Icon, view }) => (
							<button
								type="button"
								key={label}
								onClick={() => go(view)}
								aria-label={`${label}: ${count}`}
								className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-2.5 py-2 text-left backdrop-blur-md transition-colors duration-150 hover:border-white/30 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 sm:flex-col sm:items-stretch sm:gap-1.5 sm:rounded-2xl sm:p-3"
							>
								<span className="order-2 flex min-w-0 flex-1 items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-[0.06em] text-white/85 sm:order-none sm:flex-none">
									<span className="truncate sm:overflow-visible">{label}</span>
									<Icon className="h-3.5 w-3.5 shrink-0 text-white/80" />
								</span>
								<span className="font-display text-lg font-bold leading-none text-white tabular-nums sm:text-2xl">
									{count}
								</span>
								<span className="hidden items-center justify-between gap-2 text-[11px] text-white/75 sm:flex">
									{note}
									<ArrowUpRight className="h-3 w-3" />
								</span>
							</button>
						))}
					</div>
				</div>
			</div>

			<div className="grid gap-4 md:grid-cols-12">
				<div className="flex min-w-0 flex-col gap-4 md:col-span-7 xl:col-span-8">
					{latest ? (
						<div className={PANEL}>
							<SectionHeader title="Última Sessão & Crônica" Icon={RpgSession}>
								<span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
									Sessão #{latest.number}
								</span>
								<button
									type="button"
									className={LINK}
									onClick={() => go("sessions")}
								>
									Ver todas <ArrowUpRight className="h-3 w-3" />
								</button>
							</SectionHeader>
							<div>
								<p className="text-xs text-muted-foreground tabular-nums">
									{latest.date}
								</p>
								<p className="font-display mt-1 text-lg font-bold leading-tight text-foreground">
									{latest.title}
								</p>
								<p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">
									{latest.summary}
								</p>
							</div>
							<div className="border-l-2 border-border pl-3">
								<p className="text-xs font-semibold text-muted-foreground">
									Gancho / Próximos Passos da Aventura
								</p>
								<p className="mt-0.5 text-[13px] font-medium text-foreground">
									O selo brilhou quando Sael tocou o livro sem título.
								</p>
							</div>
							<div className="flex flex-wrap gap-2">
								<span className="chip-neutral">
									<RpgMap className="h-3 w-3" /> Biblioteca Submersa
								</span>
								<span className="chip-neutral">
									<RpgParty className="h-3 w-3" /> Arquivista Hel, Ravena
								</span>
							</div>
						</div>
					) : null}

					<div className={PANEL}>
						<SectionHeader title="Missões em Andamento" Icon={RpgQuest}>
							<span className="font-mono text-[11px] text-muted-foreground">
								{active.length} ativas
							</span>
							<button
								type="button"
								className={LINK}
								onClick={() => go("quests")}
							>
								Ver todas <ArrowUpRight className="h-3 w-3" />
							</button>
						</SectionHeader>
						{active.length === 0 ? (
							<p className="text-[13px] text-muted-foreground">
								Todas as missões foram concluídas. O Mestre vai gostar disso.
							</p>
						) : (
							<div className="-mx-2 flex flex-col">
								{active.slice(0, 3).map((quest) => (
									<button
										type="button"
										key={quest.id}
										onClick={() => go("quests")}
										className={cn(
											ROW_BUTTON,
											"flex flex-col gap-1.5 px-2 py-2.5",
										)}
									>
										<span className="flex flex-wrap items-center gap-2">
											<span className="chip-neutral uppercase tracking-[0.06em]">
												{quest.main ? "Principal" : "Secundária"}
											</span>
											<span className="text-[13px] font-semibold text-foreground">
												{quest.title}
											</span>
										</span>
										<span className="text-xs text-muted-foreground">
											{quest.note}
										</span>
										<span className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
											<span className="inline-flex items-center gap-1">
												<RpgHero className="h-3 w-3" /> {quest.giver}
											</span>
											<span className="inline-flex items-center gap-1">
												<RpgMap className="h-3 w-3" /> {quest.place}
											</span>
										</span>
									</button>
								))}
							</div>
						)}
					</div>

					<div className={PANEL}>
						<SectionHeader title="Grupo de Aventureiros" Icon={RpgParty}>
							<span className="font-mono text-[11px] text-muted-foreground">
								{party.length} heróis
							</span>
							<button
								type="button"
								className={LINK}
								onClick={() => go("characters")}
							>
								Ver todos <ArrowUpRight className="h-3 w-3" />
							</button>
						</SectionHeader>
						<div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
							{party.map((hero) => (
								<div key={hero.id} className="min-w-0">
									<div className="flex items-center gap-3">
										<HeroAvatar name={hero.name} />
										<div className="min-w-0 flex-1">
											<p className="truncate text-[13px] font-semibold text-foreground">
												{hero.name}
											</p>
											<p className="truncate text-[11px] text-muted-foreground">
												{hero.role}
											</p>
										</div>
										<span className="chip-neutral">Nv. {hero.level}</span>
									</div>
									<div className="mt-3">
										<HpBar hero={hero} />
									</div>
								</div>
							))}
						</div>
					</div>
				</div>

				<div className="flex min-w-0 flex-col gap-4 md:col-span-5 xl:col-span-4">
					<div className={PANEL}>
						<SectionHeader title="Grimório da Mesa" Icon={RpgTome} />
						<div className="-mx-2 flex flex-col divide-y divide-border/50">
							{grimoire.map(({ label, count, Icon, view }) => (
								<button
									type="button"
									key={label}
									onClick={() => go(view)}
									aria-label={`${label}: ${count}`}
									className={cn(
										ROW_BUTTON,
										"flex min-h-[40px] items-center justify-between gap-3 rounded-none px-2 py-2",
									)}
								>
									<span className="flex min-w-0 items-center gap-2.5">
										<Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
										<span className="truncate text-[13px] font-semibold text-foreground">
											{label}
										</span>
									</span>
									<span className="font-mono text-xs text-muted-foreground tabular-nums">
										{count}
									</span>
								</button>
							))}
						</div>
					</div>

					<div className={PANEL}>
						<div className="flex items-start justify-between gap-3">
							<div>
								<p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
									Timeline
								</p>
								<p className="mt-1 text-sm font-semibold text-foreground">
									Atividade recente
								</p>
							</div>
							<History className="h-4 w-4 text-muted-foreground" />
						</div>
						<ul className="flex flex-col gap-3">
							{[
								{
									Icon: Pencil,
									verb: "editou",
									kind: "sessão",
									name: latest?.title ?? "Sessão",
									when: "1h",
								},
								{
									Icon: Plus,
									verb: "criou",
									kind: "npc",
									name: DEMO_WORLD.npcs[0].name,
									when: "2h",
								},
							].map(({ Icon, verb, kind, name, when }) => (
								<li key={name} className="flex items-start gap-2.5">
									<Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
									<span className="min-w-0 flex-1">
										<span className="block text-xs text-muted-foreground">
											<span className="font-semibold text-foreground">
												{verb}
											</span>{" "}
											{kind} · por Mestre
										</span>
										<span className="block truncate text-[13px] font-semibold text-foreground">
											{name}
										</span>
									</span>
									<span className="text-[11px] text-muted-foreground tabular-nums">
										{when}
									</span>
								</li>
							))}
						</ul>
					</div>
				</div>
			</div>
		</div>
	);
}

function CharactersView({
	party,
	onHp,
}: {
	party: DemoHero[];
	onHp: (id: string, delta: number) => void;
}) {
	return (
		<div className="flex flex-col gap-5">
			<ViewHeader
				title="Personagens"
				description="Experimente: aplique dano ou cure o grupo. A dashboard acompanha."
			/>
			<div className="grid gap-3 sm:grid-cols-2">
				{party.map((hero) => (
					<div key={hero.id} className={PANEL}>
						<div className="flex items-center gap-3">
							<HeroAvatar name={hero.name} />
							<div className="min-w-0">
								<p className="truncate text-sm font-semibold text-foreground">
									{hero.name}
								</p>
								<p className="truncate text-xs text-muted-foreground">
									{hero.role} · Nv. {hero.level}
								</p>
							</div>
						</div>
						<HpBar hero={hero} />
						<div className="flex gap-2">
							<button
								type="button"
								className={cn(SMALL_BUTTON, "flex-1")}
								onClick={() => onHp(hero.id, -5)}
								disabled={hero.hp === 0}
								aria-label={`Aplicar 5 de dano em ${hero.name}`}
							>
								<Minus className="h-3.5 w-3.5" /> Dano 5
							</button>
							<button
								type="button"
								className={cn(SMALL_BUTTON, "flex-1")}
								onClick={() => onHp(hero.id, 5)}
								disabled={hero.hp === hero.max}
								aria-label={`Curar 5 pontos de vida de ${hero.name}`}
							>
								<Heart className="h-3.5 w-3.5" /> Curar 5
							</button>
						</div>
					</div>
				))}
			</div>
		</div>
	);
}

type QuestFilter = "active" | "done" | "all";
const QUEST_FILTERS: { key: QuestFilter; label: string }[] = [
	{ key: "active", label: "Ativas" },
	{ key: "done", label: "Concluídas" },
	{ key: "all", label: "Todas" },
];

function QuestsView({
	quests,
	onToggle,
}: {
	quests: DemoQuest[];
	onToggle: (id: string) => void;
}) {
	const [filter, setFilter] = useState<QuestFilter>("active");
	const visible = quests.filter((q) =>
		filter === "all" ? true : filter === "done" ? q.done : !q.done,
	);
	return (
		<div className="flex flex-col gap-5">
			<ViewHeader
				title="Missões"
				description="Conclua uma missão e ela sai da lista de ativas na dashboard."
				action={
					<div
						role="tablist"
						aria-label="Filtrar missões"
						className="flex rounded-lg bg-surface-2 p-0.5"
					>
						{QUEST_FILTERS.map(({ key, label }) => (
							<button
								type="button"
								role="tab"
								aria-selected={filter === key}
								key={key}
								onClick={() => setFilter(key)}
								className={cn(
									"min-h-[32px] rounded-md px-3 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
									filter === key
										? "bg-foreground/10 text-foreground"
										: "text-muted-foreground hover:text-foreground",
								)}
							>
								{label}
							</button>
						))}
					</div>
				}
			/>
			<div className="flex flex-col gap-3">
				{visible.length === 0 ? (
					<p className="surface-panel rounded-xl p-4 text-[13px] text-muted-foreground">
						Nada por aqui.
					</p>
				) : (
					visible.map((quest) => (
						<div key={quest.id} className={PANEL}>
							<div className="flex items-start justify-between gap-3">
								<div className="min-w-0">
									<p
										className={cn(
											"text-sm font-semibold",
											quest.done
												? "text-muted-foreground line-through"
												: "text-foreground",
										)}
									>
										{quest.title}
									</p>
									<p className="mt-1 text-xs text-muted-foreground">
										{quest.note}
									</p>
								</div>
								<span className={quest.main ? "chip-tint" : "chip-neutral"}>
									{quest.main ? "Principal" : "Secundária"}
								</span>
							</div>
							<div className="flex flex-wrap items-center justify-between gap-3">
								<span className="flex flex-wrap gap-x-3 text-[11px] text-muted-foreground">
									<span>Contratante: {quest.giver}</span>
									<span>{quest.place}</span>
									<span className="font-medium text-foreground">
										Recompensa: {quest.reward}
									</span>
								</span>
								<button
									type="button"
									className={SMALL_BUTTON}
									onClick={() => onToggle(quest.id)}
								>
									{quest.done ? (
										<>
											<RotateCcw className="h-3.5 w-3.5" /> Reabrir
										</>
									) : (
										<>
											<Check className="h-3.5 w-3.5" /> Concluir
										</>
									)}
								</button>
							</div>
						</div>
					))
				)}
			</div>
		</div>
	);
}

function SessionsView({
	sessions,
	onRegister,
}: {
	sessions: DemoSession[];
	onRegister: () => void;
}) {
	return (
		<div className="flex flex-col gap-5">
			<ViewHeader
				title="Sessões"
				description="O diário da campanha, da mais recente para a mais antiga."
				action={
					<button
						type="button"
						onClick={onRegister}
						className="impact-fill inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
					>
						<Plus className="h-3.5 w-3.5" /> Registrar Sessão
					</button>
				}
			/>
			<div className="flex flex-col gap-3">
				{sessions.map((session) => (
					<div
						key={session.id}
						className={cn(
							PANEL,
							session.draft && "surface-panel-tint animate-in fade-in-0",
						)}
					>
						<div className="flex items-center gap-2">
							<span className="chip-tint tabular-nums">#{session.number}</span>
							{session.draft ? (
								<span className="chip-neutral">Rascunho</span>
							) : null}
							<span className="ml-auto text-[11px] text-muted-foreground tabular-nums">
								{session.date}
							</span>
						</div>
						<p className="font-display text-base font-bold leading-tight text-foreground">
							{session.title}
						</p>
						<p className="text-[13px] leading-relaxed text-muted-foreground">
							{session.summary}
						</p>
					</div>
				))}
			</div>
		</div>
	);
}

function WorldView({ kind }: { kind: DemoWorldKey }) {
	const [query, setQuery] = useState("");
	const deferred = useDeferredValue(query);
	const meta = WORLD_META[kind];
	const entries = DEMO_WORLD[kind];
	const filtered = useMemo(() => {
		const q = deferred.trim().toLowerCase();
		if (!q) return entries;
		return entries.filter((e) =>
			`${e.name} ${e.tag} ${e.note}`.toLowerCase().includes(q),
		);
	}, [deferred, entries]);

	return (
		<div className="flex flex-col gap-5">
			<ViewHeader
				title={meta.title}
				description={`${entries.length} registros nesta campanha.`}
			/>
			<label className="flex min-h-[40px] items-center gap-2 rounded-lg bg-surface-2/70 px-3 text-[13px] text-muted-foreground focus-within:ring-2 focus-within:ring-ring">
				<Search className="h-3.5 w-3.5 shrink-0" />
				<span className="sr-only">Buscar em {meta.title}</span>
				<input
					value={query}
					onChange={(event) => setQuery(event.target.value)}
					placeholder={`Buscar em ${meta.short}…`}
					className="w-full bg-transparent text-foreground placeholder:text-muted-foreground focus:outline-none"
				/>
			</label>
			{filtered.length === 0 ? (
				<p className="surface-panel rounded-xl p-4 text-[13px] text-muted-foreground">
					{meta.empty} com “{deferred}”.
				</p>
			) : (
				<div className="grid gap-3 sm:grid-cols-2">
					{filtered.map((entry) => (
						<div key={entry.name} className={PANEL}>
							<div className="flex items-center gap-3">
								<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
									<meta.Icon className="h-4 w-4" strokeWidth={1.9} />
								</span>
								<div className="min-w-0 flex-1">
									<p className="truncate text-sm font-semibold text-foreground">
										{entry.name}
									</p>
									<span className="chip-neutral mt-1 inline-flex">
										{entry.tag}
									</span>
								</div>
							</div>
							<p className="text-[13px] leading-relaxed text-muted-foreground">
								{entry.note}
							</p>
						</div>
					))}
				</div>
			)}
		</div>
	);
}

/* ── Moldura do app ───────────────────────────────────────────────── */

function NavButton({
	label,
	Icon,
	active,
	onClick,
	compact,
}: {
	label: string;
	Icon: Icon;
	active: boolean;
	onClick: () => void;
	compact?: boolean;
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			aria-current={active ? "page" : undefined}
			className={cn(
				"flex shrink-0 items-center gap-2.5 rounded-lg text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
				compact ? "min-h-[36px] px-3" : "min-h-[34px] w-full px-2.5",
				active
					? "bg-surface-2 font-medium text-foreground"
					: "font-medium text-muted-foreground hover:bg-surface-2/60 hover:text-foreground",
			)}
		>
			<Icon className="h-3.5 w-3.5 shrink-0" />
			{label}
		</button>
	);
}

export function LandingProductPreview() {
	const [view, setView] = useState<View>("dashboard");
	const [party, setParty] = useState<DemoHero[]>(DEMO_PARTY);
	const [quests, setQuests] = useState<DemoQuest[]>(DEMO_QUESTS);
	const [sessions, setSessions] = useState<DemoSession[]>(DEMO_SESSIONS);
	const scrollRef = useRef<HTMLDivElement>(null);

	const go = (next: View) => {
		setView(next);
		if (scrollRef.current) scrollRef.current.scrollTop = 0;
	};

	const changeHp = (id: string, delta: number) => {
		setParty((current) =>
			current.map((hero) =>
				hero.id === id
					? { ...hero, hp: Math.min(hero.max, Math.max(0, hero.hp + delta)) }
					: hero,
			),
		);
	};

	const toggleQuest = (id: string) => {
		setQuests((current) =>
			current.map((quest) =>
				quest.id === id ? { ...quest, done: !quest.done } : quest,
			),
		);
	};

	const registerSession = () => {
		setSessions((current) => {
			const number = Math.max(...current.map((s) => s.number)) + 1;
			return [
				{
					id: `s${number}`,
					number,
					title: `Sessão ${number} · sem título`,
					date: "Hoje",
					summary:
						"Rascunho criado. No app de verdade, você escreve o resumo e liga NPCs, locais e missões.",
					draft: true,
				},
				...current,
			];
		});
		go("sessions");
	};

	const allNav = NAV.flatMap((group) => group.items);
	const ViewIcon = VIEW_ICON[view];

	return (
		<section
			aria-label="Demonstração interativa do Arkhiveon"
			className="surface-panel flex h-full overflow-hidden rounded-2xl bg-sidebar text-left shadow-[0_40px_120px_-40px_var(--primary)] backdrop-blur-md"
		>
			<nav
				aria-label="Menu da demonstração"
				className="hidden w-[200px] shrink-0 flex-col gap-4 overflow-y-auto px-2 py-3 lg:flex"
			>
				<div className="flex items-center gap-2 px-1">
					<img src="/favicon.svg" alt="" className="h-7 w-7" />
					<span className="font-display text-[15px] font-bold tracking-[0.06em] text-foreground">
						Arkhiveon
					</span>
				</div>
				<div className="flex items-center gap-2.5 rounded-lg border border-border/70 bg-surface-2/40 p-2">
					<span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/20 text-[11px] font-bold text-primary">
						CV
					</span>
					<span className="min-w-0">
						<span className="block truncate text-xs font-semibold text-foreground">
							Crônicas de Vellmora
						</span>
						<span className="block truncate text-[11px] text-muted-foreground">
							Mestre
						</span>
					</span>
				</div>
				{NAV.map(({ group, items }) => (
					<div key={group} className="flex flex-col gap-0.5">
						<span className="px-2.5 pb-1 text-[11px] font-medium text-foreground/70">
							{group}
						</span>
						{items.map((item) => (
							<NavButton
								key={item.view}
								label={item.label}
								Icon={item.Icon}
								active={view === item.view}
								onClick={() => go(item.view)}
							/>
						))}
					</div>
				))}
			</nav>

			<div className="flex min-w-0 flex-1 flex-col bg-background lg:rounded-tl-[1.75rem] lg:shadow-[0_0_2.5px_1px_var(--border)]">
				<div className="hidden h-12 shrink-0 items-center justify-between gap-4 border-b border-surface-line px-4 sm:px-5 lg:flex">
					<span className="flex min-w-0 items-center gap-2.5 text-sm font-semibold text-foreground">
						<PanelLeft className="hidden h-4 w-4 shrink-0 text-muted-foreground lg:block" />
						<span
							aria-hidden="true"
							className="hidden h-4 w-px bg-border lg:block"
						/>
						<ViewIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
						<span className="truncate">{VIEW_TITLE[view]}</span>
					</span>
					<span className="chip-tint hidden sm:inline-flex">
						Demonstração · nada é salvo
					</span>
				</div>

				{/* Menu compacto: abaixo de lg o menu lateral some. */}
				<nav
					aria-label="Menu da demonstração (compacto)"
					className="flex shrink-0 gap-1 overflow-x-auto border-b border-surface-line px-3 py-2 lg:hidden"
				>
					{allNav.map((item) => (
						<NavButton
							key={item.view}
							label={item.label}
							Icon={item.Icon}
							active={view === item.view}
							onClick={() => go(item.view)}
							compact
						/>
					))}
				</nav>

				<div
					ref={scrollRef}
					className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-6"
				>
					{view === "dashboard" ? (
						<DashboardView
							party={party}
							quests={quests}
							sessions={sessions}
							go={go}
							onRegisterSession={registerSession}
						/>
					) : view === "characters" ? (
						<CharactersView party={party} onHp={changeHp} />
					) : view === "quests" ? (
						<QuestsView quests={quests} onToggle={toggleQuest} />
					) : view === "sessions" ? (
						<SessionsView sessions={sessions} onRegister={registerSession} />
					) : (
						<WorldView key={view} kind={view} />
					)}
				</div>
			</div>
		</section>
	);
}
