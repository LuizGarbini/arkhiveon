import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
	CreditCard,
	Keyboard,
	LogOut,
	Music,
	PanelLeft,
	PanelLeftClose,
	PanelLeftOpen,
	Search,
	Settings,
	Sparkles,
	User,
} from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { GlobalSearch } from "@/components/global-search";
import {
	RpgBanner,
	RpgChest,
	RpgDashboard,
	RpgGallery,
	RpgHero,
	RpgLibrary,
	RpgLineage,
	RpgMap,
	RpgNoticeBoard,
	RpgParty,
	RpgQuest,
	RpgSession,
	RpgTome,
	RpgWorld,
} from "@/components/icons/rpg-icons";
import { JamPresenceSync } from "@/components/jam-presence-sync";
import { KeyboardShortcutsDialog } from "@/components/keyboard-shortcuts-dialog";
import { NotificationsPopover } from "@/components/notifications-popover";
import { personName } from "@/lib/account/person-name";

// O histórico de novidades é texto que cresce a cada versão: só baixa depois
// que a tela já abriu (para o ponto de "não lido") ou quando o painel abre.
const ChangelogPanel = lazy(() =>
	import("@/components/changelog-panel").then((m) => ({
		default: m.ChangelogPanel,
	})),
);
const loadLatestUpdateId = () =>
	import("@/data/updates").then((m) => m.CHANGELOG_DATA[0]?.id);

const SpotifyJamCard = lazy(() =>
	import("@/components/spotify-jam-card").then((m) => ({
		default: m.SpotifyJamCard,
	})),
);

import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/lib/auth";
import {
	clickShortcutAction,
	focusMainContent,
	focusPageSearch,
	GLOBAL_SEARCH_SHORTCUT_ARIA,
	getPrimaryModifierLabel,
	hasOpenBlockingDialog,
	isEditableShortcutTarget,
	NAVIGATION_SHORTCUTS,
	SHORTCUT_HELP_SHORTCUT_ARIA,
} from "@/lib/keyboard-shortcuts";
import { useIsCampaignMaster, useRPGStore } from "@/lib/store";
import { useShortcutViewport } from "@/lib/use-shortcut-viewport";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Button, buttonVariants } from "./ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

const PAGE_ICONS: [string, typeof RpgDashboard][] = [
	["/characters", RpgHero],
	["/quests", RpgQuest],
	["/family-tree", RpgLineage],
	["/sessions", RpgSession],
	["/world", RpgWorld],
	["/npcs", RpgParty],
	["/factions", RpgBanner],
	["/news", RpgNoticeBoard],
	["/items", RpgChest],
	["/locations", RpgMap],
	["/lore", RpgTome],
	["/library", RpgLibrary],
	["/images", RpgGallery],
];

/** Ícone da seção atual, o mesmo da barra lateral. */
function getPageIcon(pathname: string) {
	return PAGE_ICONS.find(([p]) => pathname.startsWith(p))?.[1] ?? RpgDashboard;
}

interface AppHeaderProps {
	isSidebarOpen: boolean;
	onToggleSidebar: () => void;
	/** Desktop: recolhe/expande a barra lateral. */
	isSidebarCollapsed?: boolean;
	onToggleCollapse?: () => void;
}

export function AppHeader({
	isSidebarOpen,
	onToggleSidebar,
	isSidebarCollapsed = false,
	onToggleCollapse,
}: AppHeaderProps) {
	const { user, signOut } = useAuth();
	const isMaster = useIsCampaignMaster();
	const activeCampaignId = useRPGStore((state) => state.activeCampaignId);
	const isDM = isMaster || !activeCampaignId;
	const clearLocalData = useRPGStore((state) => state.clearLocalData);
	const spotifyJamLink = useRPGStore((state) => state.spotifyJamLink);
	const spotifyUser = useRPGStore((state) => state.spotifyUser);
	const notifications = useRPGStore((state) => state.notifications);
	const navigate = useNavigate();
	const location = useLocation();
	const toast = useToast();
	const [isSigningOut, setIsSigningOut] = useState(false);
	const [isChangelogOpen, setIsChangelogOpen] = useState(false);
	const [changelogRequested, setChangelogRequested] = useState(false);
	const [hasUnreadUpdates, setHasUnreadUpdates] = useState(false);
	const [isSpotifyOpen, setIsSpotifyOpen] = useState(false);

	useEffect(() => {
		let cancelled = false;
		void loadLatestUpdateId().then((latestUpdateId) => {
			if (cancelled || !latestUpdateId) return;
			const lastSeenId = localStorage.getItem("arkhiveon_last_seen_update");
			if (lastSeenId !== latestUpdateId) setHasUnreadUpdates(true);
		});
		return () => {
			cancelled = true;
		};
	}, []);

	const lastNotificationRef = useRef<string | null>(null);

	useEffect(() => {
		if (notifications.length > 0) {
			const latest = notifications[0];
			if (latest.id !== lastNotificationRef.current) {
				lastNotificationRef.current = latest.id;
				if (!latest.read && Date.now() - latest.createdAt < 10000) {
					if (latest.variant === "success") {
						toast.success({
							title: latest.title,
							description: latest.description,
						});
					} else if (latest.variant === "error") {
						toast.error({
							title: latest.title,
							description: latest.description,
						});
					} else {
						toast.info({
							title: latest.title,
							description: latest.description,
						});
					}
				}
			}
		}
	}, [notifications, toast]);

	const userName = personName(user) ?? "Aventureiro";
	const userEmail = user?.email || "contato@arkhiveon.com";
	const userImage = spotifyUser?.image || "";
	const initials = userName
		.split(" ")
		.map((n) => n[0])
		.join("")
		.toUpperCase()
		.slice(0, 2);
	const pageTitle = getPageTitle(location.pathname);
	const PageIcon = getPageIcon(location.pathname);

	async function handleSignOut() {
		if (isSigningOut) return;
		setIsSigningOut(true);
		const error = await signOut();
		setIsSigningOut(false);

		if (error) {
			toast.error({
				title: "Não foi possível sair",
				description: error,
			});
			return;
		}

		clearLocalData();
		toast.success({
			title: "Sessão encerrada",
			description: "Você saiu do Arkhiveon com segurança.",
		});
		await navigate({ to: "/auth", search: { mode: "login" }, replace: true });
	}

	const [isSearchOpen, setIsSearchOpen] = useState(false);
	const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
	const [shortcutAnnouncement, setShortcutAnnouncement] = useState("");
	const supportsShortcuts = useShortcutViewport();
	const primaryModifierLabel = getPrimaryModifierLabel();

	useEffect(() => {
		if (!supportsShortcuts) {
			setIsShortcutsOpen(false);
			return;
		}

		const handleKeyDown = (e: KeyboardEvent) => {
			const key = e.key.toLowerCase();
			const isPrimaryModifier = e.metaKey || e.ctrlKey;
			const isDialogOpen = hasOpenBlockingDialog();

			if (
				isPrimaryModifier &&
				!e.altKey &&
				!e.shiftKey &&
				key === "k" &&
				!isDialogOpen
			) {
				e.preventDefault();
				setIsSearchOpen(true);
				setIsShortcutsOpen(false);
				return;
			}

			if (
				isPrimaryModifier &&
				!e.altKey &&
				!e.shiftKey &&
				e.key === "/" &&
				!isDialogOpen
			) {
				e.preventDefault();
				setIsShortcutsOpen(true);
				setIsSearchOpen(false);
				return;
			}

			if (isDialogOpen || isEditableShortcutTarget(e.target)) return;

			if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
				const navigationShortcut = NAVIGATION_SHORTCUTS.find(
					(shortcut) => shortcut.key === key,
				);

				if (navigationShortcut) {
					e.preventDefault();
					setShortcutAnnouncement(`Navegando para ${navigationShortcut.label}`);
					void navigate({ to: navigationShortcut.to });
					return;
				}

				if (key === "s") {
					e.preventDefault();
					if (focusPageSearch()) {
						setShortcutAnnouncement("Filtro da página em foco");
					} else {
						setIsSearchOpen(true);
					}
					return;
				}

				if (key === "n") {
					e.preventDefault();
					if (clickShortcutAction("new")) {
						setShortcutAnnouncement("Ação de novo registro aberta");
					}
					return;
				}

				if (key === "m") {
					e.preventDefault();
					if (focusMainContent()) {
						setShortcutAnnouncement("Conteúdo principal em foco");
					}
				}
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [navigate, supportsShortcuts]);

	return (
		<>
			{spotifyJamLink && <JamPresenceSync />}
			{isSearchOpen && (
				<GlobalSearch open={isSearchOpen} onOpenChange={setIsSearchOpen} />
			)}
			{supportsShortcuts && isShortcutsOpen && (
				<KeyboardShortcutsDialog
					open={isShortcutsOpen}
					onOpenChange={setIsShortcutsOpen}
				/>
			)}
			<span className="sr-only" aria-live="polite">
				{shortcutAnnouncement}
			</span>
			<header className="sticky top-0 z-50 flex min-h-16 w-full md:min-h-[72px] md:px-8 items-center justify-between border-b border-border/40 bg-background/85 px-6 backdrop-blur-md">
				<div className="flex flex-1 items-center gap-4">
					<Button
						variant="ghost"
						size="icon"
						aria-label={
							isSidebarOpen ? "Fechar menu lateral" : "Abrir menu lateral"
						}
						onClick={onToggleSidebar}
						className="size-9 pointer-coarse:size-[44px] rounded-xl text-muted-foreground hover:bg-muted/60 hover:text-foreground md:hidden"
					>
						{isSidebarOpen ? (
							<PanelLeftClose className="h-4 w-4" />
						) : (
							<PanelLeftOpen className="h-4 w-4" />
						)}
					</Button>

					{/* Desktop: recolhe a barra lateral; divisor; ícone + título da página */}
					{onToggleCollapse ? (
						<button
							type="button"
							onClick={onToggleCollapse}
							aria-label={
								isSidebarCollapsed
									? "Expandir menu lateral"
									: "Recolher menu lateral"
							}
							aria-expanded={!isSidebarCollapsed}
							title={
								isSidebarCollapsed
									? "Expandir menu lateral"
									: "Recolher menu lateral"
							}
							className="-ml-2 hidden size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:flex [@media(hover:hover)]:hover:bg-muted/60 [@media(hover:hover)]:hover:text-foreground"
						>
							<PanelLeft className="size-4" aria-hidden="true" />
						</button>
					) : null}

					<div className="hidden h-4 w-px bg-border sm:block" />
					<Link
						to="/dashboard"
						className="group hidden min-w-36 items-center gap-2 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 sm:flex"
						aria-label="Ir para a visão inicial (Dashboard)"
					>
						<PageIcon
							className="hidden size-4 shrink-0 text-muted-foreground md:block"
							aria-hidden="true"
						/>
						<span className="flex flex-col">
							{/* Com a barra lateral à vista (md+), a marca já está nela. */}
							<span className="text-[9px] font-semibold uppercase tracking-[0.24em] text-muted-foreground transition-colors group-hover:text-primary md:hidden">
								Arkhiveon
							</span>
							<span className="mt-0.5 text-[13px] font-bold text-foreground md:mt-0 md:text-sm md:font-medium">
								{pageTitle}
							</span>
						</span>
					</Link>

					<div className="hidden flex-1 items-center justify-center md:flex">
						<button
							type="button"
							aria-label="Abrir pesquisa global"
							aria-keyshortcuts={GLOBAL_SEARCH_SHORTCUT_ARIA}
							onClick={() => setIsSearchOpen(true)}
							className="relative w-full max-w-md group"
						>
							<Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-foreground/75 group-hover:text-primary transition-colors" />
							<div className="flex h-10 w-full items-center gap-2 rounded-xl bg-muted/60 px-9 text-[13px] text-foreground/75 ring-1 ring-inset ring-foreground/10 transition-[box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:bg-muted/80 group-hover:text-foreground group-hover:ring-primary/45">
								<span className="min-w-0 truncate">
									Pesquisar no Arkhiveon...
								</span>
								<kbd className="pointer-events-none ml-auto hidden h-5 shrink-0 select-none items-center gap-1 rounded bg-background px-1.5 font-mono text-[10px] font-medium text-muted-foreground ring-1 ring-inset ring-foreground/10 sm:flex">
									<span>{primaryModifierLabel}</span>K
								</kbd>
							</div>
						</button>
					</div>
				</div>

				<div className="flex items-center gap-2.5">
					{supportsShortcuts && (
						<Button
							type="button"
							variant="ghost"
							size="icon"
							aria-label="Abrir atalhos de teclado"
							aria-keyshortcuts={SHORTCUT_HELP_SHORTCUT_ARIA}
							title={`Atalhos de teclado (${primaryModifierLabel}+/)`}
							onClick={() => setIsShortcutsOpen(true)}
							className="size-9 pointer-coarse:size-[44px] rounded-xl text-muted-foreground hover:bg-muted/60 hover:text-foreground"
						>
							<Keyboard className="h-4 w-4" />
						</Button>
					)}
					<Button
						type="button"
						variant="ghost"
						size="icon"
						aria-label="Abrir novidades e changelog"
						title="Novidades e Atualizações"
						onClick={() => {
							setChangelogRequested(true);
							setIsChangelogOpen(true);
							setHasUnreadUpdates(false);
							void loadLatestUpdateId().then((latestUpdateId) => {
								if (latestUpdateId) {
									localStorage.setItem(
										"arkhiveon_last_seen_update",
										latestUpdateId,
									);
								}
							});
						}}
						className="relative size-9 pointer-coarse:size-[44px] rounded-xl text-muted-foreground hover:bg-muted/60 hover:text-foreground"
					>
						<Sparkles className="h-4 w-4" />
						{hasUnreadUpdates && (
							<span className="absolute right-2 top-2 flex h-1.5 w-1.5 rounded-full bg-purple-500 animate-pulse" />
						)}
					</Button>
					<NotificationsPopover />

					<Popover open={isSpotifyOpen} onOpenChange={setIsSpotifyOpen}>
						<PopoverTrigger
							className={cn(
								buttonVariants({ variant: "ghost", size: "icon" }),
								"relative size-9 pointer-coarse:size-[44px] rounded-xl text-muted-foreground hover:bg-emerald-500/10 hover:text-emerald-400",
							)}
							aria-label="Abrir Spotify Jam"
							title="Spotify Jam"
						>
							<Music className="h-4 w-4" />
							{spotifyJamLink && (
								<span className="absolute right-2 top-2 flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
							)}
						</PopoverTrigger>
						<PopoverContent
							className="w-[380px] overflow-hidden p-0"
							align="end"
						>
							{isSpotifyOpen && (
								<Suspense
									fallback={
										<div className="flex h-56 w-full flex-col items-center justify-center gap-3 bg-card-elevated p-6 text-center">
											<div className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
											<span className="text-xs font-medium text-muted-foreground">
												Carregando Spotify Jam...
											</span>
										</div>
									}
								>
									<SpotifyJamCard isDM={isDM} />
								</Suspense>
							)}
						</PopoverContent>
					</Popover>

					<div className="mx-1 h-4 w-px bg-border/40" />

					<DropdownMenu>
						<DropdownMenuTrigger
							className={cn(
								"flex size-9 pointer-coarse:size-[44px] items-center justify-center overflow-hidden rounded-full border border-border/70 transition-[opacity,transform,box-shadow] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:opacity-90 hover:shadow-md active:scale-[0.97] focus:outline-none",
							)}
							aria-label="Abrir menu da conta"
						>
							{/* A inicial vem da sessão, que já existe: não espera a mesa. */}
							<Avatar className="h-full w-full">
								<AvatarImage src={userImage} />
								<AvatarFallback className="bg-primary/10 text-[10px] font-bold text-primary">
									{initials}
								</AvatarFallback>
							</Avatar>
						</DropdownMenuTrigger>
						<DropdownMenuContent className="w-56" align="end">
							<DropdownMenuGroup>
								<DropdownMenuLabel className="px-2.5 font-normal">
									<div className="flex items-center gap-3 py-1.5">
										<Avatar className="h-9 w-9 border border-border/60">
											<AvatarImage src={userImage} />
											<AvatarFallback className="bg-primary/10 text-xs font-bold text-primary">
												{initials}
											</AvatarFallback>
										</Avatar>
										<div className="flex flex-col space-y-0.5 min-w-0 flex-1">
											<p className="text-sm font-bold text-foreground truncate">
												{userName}
											</p>
											<p className="text-xs text-muted-foreground truncate">
												{userEmail}
											</p>
										</div>
									</div>
								</DropdownMenuLabel>
							</DropdownMenuGroup>
							<DropdownMenuSeparator className="bg-border/50" />
							<DropdownMenuGroup>
								<DropdownMenuItem
									onClick={() => void navigate({ to: "/account" })}
									className="gap-2 text-xs font-medium focus:bg-primary/10 focus:text-primary cursor-pointer"
								>
									<User className="h-3.5 w-3.5" />
									<span>Minha Conta</span>
								</DropdownMenuItem>
								<DropdownMenuItem
									onClick={() => void navigate({ to: "/settings" })}
									className="gap-2 text-xs font-medium focus:bg-primary/10 focus:text-primary cursor-pointer"
								>
									<Settings className="h-3.5 w-3.5" />
									<span>Configurações</span>
								</DropdownMenuItem>
								<DropdownMenuItem
									onClick={() => void navigate({ to: "/billing", search: {} })}
									className="gap-2 text-xs font-medium focus:bg-primary/10 focus:text-primary cursor-pointer"
								>
									<CreditCard className="h-3.5 w-3.5" />
									<span>Plano & Assinatura</span>
								</DropdownMenuItem>
							</DropdownMenuGroup>
							<DropdownMenuSeparator className="bg-border/50" />
							<DropdownMenuItem
								variant="destructive"
								onClick={() => void handleSignOut()}
								disabled={isSigningOut}
								className="gap-2 text-xs font-bold cursor-pointer"
							>
								<LogOut className="h-3.5 w-3.5" />
								<span>{isSigningOut ? "Saindo..." : "Sair do Arkhiveon"}</span>
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				</div>
			</header>
			{changelogRequested && (
				<Suspense fallback={null}>
					<ChangelogPanel
						open={isChangelogOpen}
						onClose={() => setIsChangelogOpen(false)}
					/>
				</Suspense>
			)}
		</>
	);
}

function getPageTitle(pathname: string) {
	if (pathname === "/dashboard") return "Dashboard";
	if (pathname.startsWith("/account")) return "Minha Conta";
	if (pathname.startsWith("/settings")) return "Configurações";
	if (pathname.startsWith("/dashboard")) return "Dashboard";
	if (pathname.startsWith("/characters")) return "Personagens";
	if (pathname.startsWith("/sheets")) return "Personagens";
	if (pathname.startsWith("/family-tree")) return "Árvore Genealógica";
	if (pathname.startsWith("/npcs")) return "NPCs";
	if (pathname.startsWith("/sessions")) return "Sessões";
	if (pathname.startsWith("/items")) return "Itens";
	if (pathname.startsWith("/locations")) return "Locais";
	if (pathname.startsWith("/lore")) return "Lore";
	if (pathname.startsWith("/quests")) return "Missões";
	if (pathname.startsWith("/factions")) return "Facções";
	if (pathname.startsWith("/world")) return "Visão geral";
	if (pathname.startsWith("/news")) return "Mural";
	if (pathname.startsWith("/images")) return "Imagens";
	if (pathname.startsWith("/library")) return "Biblioteca";
	if (pathname.startsWith("/billing")) return "Planos";
	if (pathname.startsWith("/consumo")) return "Consumo";
	if (pathname.startsWith("/design-system")) return "Design System";
	if (pathname.startsWith("/efeitos-de-magia")) return "Efeitos de magia";
	return "Arkhiveon";
}
