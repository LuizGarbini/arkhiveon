import {
	createRootRoute,
	Link,
	Navigate,
	Outlet,
	useNavigate,
	useRouterState,
} from "@tanstack/react-router";
import {
	AlertTriangle,
	ArrowUpRight,
	CheckCircle2,
	Crown,
	X,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ShellAiChat } from "@/components/ai-mesa/shell-ai-chat";
import { ApkUpdateBanner } from "@/components/apk-update-banner";
import { AppHeader } from "@/components/app-header";
import { selectDashboardDataStatus } from "@/components/dashboard/dashboard-count-status";
import { DashboardLoadErrorNotice } from "@/components/dashboard/dashboard-load-error";
import { GlobalError } from "@/components/global-error";
import { InstallAppNotice } from "@/components/install-app-notice";
import { LegacyWorldNamingGate } from "@/components/legacy-world-naming-gate";
import { NotFound } from "@/components/not-found";
import { CampaignImportDialog } from "@/components/portable/campaign-import-dialog";
import { RouteErrorBoundary } from "@/components/route-error";
import { Sidebar } from "@/components/sidebar";
import { Button, buttonVariants } from "@/components/ui/button";
import { ToastProvider } from "@/components/ui/toast";
import { WebUpdateBanner } from "@/components/web-update-banner";
import { useDocumentMetadata } from "@/hooks/use-document-metadata";
import { isAdminConsolePath } from "@/lib/admin/admin-api";
import { AuthProvider, useAuth } from "@/lib/auth";
import {
	isCampaignLoadPending,
	needsAppOnboarding,
	tableLoadErrorView,
} from "@/lib/campaign-bootstrap";
import { errorMessageForPeople } from "@/lib/error-copy";
import { keepPendingInvite, takePendingInvite } from "@/lib/invite-link";
import { useInviteRealtime } from "@/lib/invite-realtime";
import {
	isFullscreenTabletopPath,
	useLayoutPathname,
} from "@/lib/layout-pathname";
import { usePerformanceMode } from "@/lib/performance-mode";
import { useRPGStore } from "@/lib/store";
import { FREE_CREATION_LIMIT } from "@/lib/store/sync-slice";
import { cn } from "@/lib/utils";

const CAMPAIGN_DEPENDENT_PREFIXES = [
	"/dashboard",
	"/characters",
	"/npcs",
	"/sessions",
	"/sheets",
	"/family-tree",
	"/images",
	"/items",
	"/locations",
	"/lore",
	"/templates",
	"/factions",
	"/news",
	"/world",
	"/quests",
	"/arquivos-secretos",
];

const SIDEBAR_COLLAPSED_KEY = "arkhiveon_sidebar";

export const Route = createRootRoute({
	component: RootLayout,
	errorComponent: GlobalError,
	notFoundComponent: NotFound,
});

function RootLayout() {
	usePerformanceMode();

	return (
		<ToastProvider>
			<AuthProvider>
				<RootContent />
				<ApkUpdateBanner />
				<WebUpdateBanner />
			</AuthProvider>
		</ToastProvider>
	);
}

function RootContent() {
	const pathname = useLayoutPathname();
	const isLanding = pathname === "/";
	const isAuth = pathname === "/auth";
	// `?layout=app` abre o preview dentro do layout, para ver o erro de tela.
	const isErrorPreviewInLayout = useRouterState({
		select: (s) =>
			new URLSearchParams(s.location.searchStr).get("layout") === "app",
	});
	const isErrorPreview =
		pathname === "/error-preview" && !isErrorPreviewInLayout;
	const isPrivacy = pathname === "/privacy";
	const isTerms = pathname === "/terms";
	// A carta do convite também abre para quem ainda não tem conta.
	const isInvite = pathname.startsWith("/join/");

	if (
		isLanding ||
		isAuth ||
		isErrorPreview ||
		isPrivacy ||
		isTerms ||
		isInvite
	) {
		return <Outlet />;
	}

	return <ProtectedLayout />;
}

function ProtectedLayout() {
	const navigate = useNavigate();
	const mainContentId = useId();
	const { loading, session, plan } = useAuth();
	const authenticatedUserId = session?.user.id;
	useInviteRealtime(authenticatedUserId);
	const setupRealtime = useRPGStore((s) => s.setupRealtime);
	const clearLocalData = useRPGStore((s) => s.clearLocalData);
	const bootstrappedUserIdRef = useRef<string | null>(null);
	const syncError = useRPGStore((s) => s.syncError);
	const isDashboardLoadError = useRPGStore(
		(s) => selectDashboardDataStatus(s) === "error",
	);
	const isRetryingBase = useRPGStore((s) => s.isRetryingBase);
	const retryBaseLoad = useRPGStore((s) => s.retryBaseLoad);
	const hasActiveTableData = useRPGStore(
		(s) =>
			s.activeCampaignId !== null &&
			s.remoteLoadedCampaignId === s.activeCampaignId,
	);
	const bootstrapCampaignData = useRPGStore((s) => s.bootstrapCampaignData);
	const setUserPlan = useRPGStore((s) => s.setUserPlan);
	const [isSidebarOpen, setIsSidebarOpen] = useState(false);
	// Recolhida no desktop: escolha do usuário, lembrada no navegador. A
	// chave de preview (só em localhost) continua valendo para as gravações.
	const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
		if (typeof window === "undefined") return false;
		const isLocal =
			window.location.hostname === "localhost" ||
			window.location.hostname === "127.0.0.1";
		return (
			window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "collapsed" ||
			(isLocal &&
				window.localStorage.getItem("arkhiveon_preview_sidebar") ===
					"collapsed")
		);
	});
	const [dismissedLimitError, setDismissedLimitError] = useState<string | null>(
		null,
	);
	const isLimitError = Boolean(syncError && isCreationLimitError(syncError));
	const showLimitDialog = Boolean(
		syncError && isLimitError && dismissedLimitError !== syncError,
	);

	const pathname = useLayoutPathname();

	const getPageTitle = (pathname: string) => {
		if (pathname.startsWith("/dashboard")) return "Dashboard - Arkhiveon";
		if (pathname.startsWith("/characters")) return "Personagens - Arkhiveon";
		if (pathname.startsWith("/npcs")) return "NPCs - Arkhiveon";
		if (pathname.startsWith("/items")) return "Itens & Inventário - Arkhiveon";
		if (pathname.startsWith("/locations")) return "Locais - Arkhiveon";
		if (pathname.startsWith("/lore")) return "Lore & Conhecimento - Arkhiveon";
		if (pathname.startsWith("/factions")) return "Facções - Arkhiveon";
		if (pathname.startsWith("/quests")) return "Missões - Arkhiveon";
		if (pathname.startsWith("/world")) return "Mundo - Arkhiveon";
		if (pathname.startsWith("/sessions")) return "Sessões - Arkhiveon";
		if (pathname.startsWith("/sheets/new"))
			return "Novo Personagem - Arkhiveon";
		if (pathname.startsWith("/sheets")) return "Fichas - Arkhiveon";
		if (pathname.startsWith("/settings")) return "Configurações - Arkhiveon";
		if (pathname.startsWith("/account")) return "Minha Conta - Arkhiveon";
		if (pathname.startsWith("/billing")) return "Assinatura - Arkhiveon";
		if (pathname.startsWith("/onboarding")) return "Começar - Arkhiveon";
		if (pathname.startsWith("/family-tree"))
			return "Árvore Genealógica - Arkhiveon";
		if (pathname.startsWith("/images")) return "Galeria de Imagens - Arkhiveon";
		return "Arkhiveon";
	};

	useDocumentMetadata(getPageTitle(pathname), "", false);

	// Sincroniza o plano do Auth Context → Zustand Store
	useEffect(() => {
		setUserPlan(plan);
	}, [plan, setUserPlan]);

	useEffect(() => {
		if (!syncError || !isCreationLimitError(syncError)) {
			setDismissedLimitError(null);
		}
	}, [syncError]);

	const activeCampaignId = useRPGStore((s) => s.activeCampaignId);
	const hasAuthoritativeCampaignSnapshot = useRPGStore(
		(s) => s.hasLoadedCampaigns,
	);
	const campaignLoadStatus = useRPGStore((s) => s.campaignLoadStatus);
	const campaigns = useRPGStore((s) => s.campaigns);

	useEffect(() => {
		if (loading) return;
		if (!authenticatedUserId) {
			bootstrappedUserIdRef.current = null;
			clearLocalData();
			// Esta guarda pode agir antes de a página do convite abrir.
			keepPendingInvite(window.location.pathname);
			void navigate({ to: "/auth", search: { mode: "login" }, replace: true });
			return;
		}
		// Quem abriu um convite antes de entrar volta para ele agora.
		const invitedTo = takePendingInvite();
		if (invitedTo) {
			void navigate({
				to: "/join/$campaignId",
				params: { campaignId: invitedTo },
				replace: true,
			});
		}
		if (
			typeof window !== "undefined" &&
			window.localStorage.getItem("arkhiveon_preview_auth") === "true"
		) {
			const previewWindow = window as Window & {
				__rpg_store__?: typeof useRPGStore;
			};
			previewWindow.__rpg_store__ = useRPGStore;
			const current = useRPGStore.getState();
			useRPGStore.setState({
				hasLoadedCampaigns: true,
				campaignLoadStatus: "ready",
				activeCampaignId: current.activeCampaignId ?? "demo-tabletop",
				campaigns:
					current.campaigns.length > 0
						? current.campaigns
						: [
								{
									id: "demo-tabletop",
									name: "A Forja dos Deuses",
									description:
										"Uma crônica sombria onde relíquias arcanas despertam nas profundezas de Valência.",
									ownerId: authenticatedUserId,
									worldId: "",
									system: "ordem",
									myRole: "owner",
									createdAt: Date.now(),
								},
							],
			});
			return;
		}
		if (
			bootstrappedUserIdRef.current === authenticatedUserId &&
			useRPGStore.getState().campaignLoadStatus !== "idle"
		) {
			return;
		}
		bootstrappedUserIdRef.current = authenticatedUserId;

		// Campanhas → mesa ativa → dados; falha em qualquer etapa vira o aviso
		// único do painel (antes a falha das campanhas parava aqui e o painel
		// ficava em skeleton para sempre).
		void bootstrapCampaignData();
	}, [
		bootstrapCampaignData,
		clearLocalData,
		loading,
		navigate,
		authenticatedUserId,
	]);

	useEffect(() => {
		if (loading || !session || !activeCampaignId) return;

		const cleanup = setupRealtime();
		return () => {
			cleanup();
		};
	}, [loading, session, activeCampaignId, setupRealtime]);

	if (loading) {
		return (
			<div className="flex min-h-dvh items-center justify-center text-[13px] text-muted-foreground">
				Autenticando...
			</div>
		);
	}

	if (!session) {
		return null; // The useEffect handles the redirect without flickering the UI
	}

	// Console Admin: casca própria (Opção A), sem sidebar/cabeçalho do app.
	// O gate de acesso fica na própria rota /admin.
	if (isAdminConsolePath(pathname)) {
		return <Outlet />;
	}

	if (
		isCampaignLoadPending(campaignLoadStatus) &&
		!hasAuthoritativeCampaignSnapshot &&
		!isRetryingBase &&
		// No painel, sidebar/cabeçalho/hero aparecem na hora e só o conteúdo
		// fica em skeleton (sem tela preta "Carregando campanhas...").
		!pathname.startsWith("/dashboard")
	) {
		return (
			<div className="flex min-h-dvh items-center justify-center text-[13px] text-muted-foreground">
				Carregando campanhas...
			</div>
		);
	}

	const onboarding = needsAppOnboarding({
		campaignLoadStatus,
		campaignCount: campaigns.length,
	});

	const isCampaignDependentRoute = CAMPAIGN_DEPENDENT_PREFIXES.some((prefix) =>
		pathname.startsWith(prefix),
	);

	if (
		onboarding &&
		isCampaignDependentRoute &&
		!pathname.startsWith("/onboarding")
	) {
		return <Navigate to="/onboarding" replace />;
	}

	if (!onboarding && pathname.startsWith("/onboarding")) {
		return <Navigate to="/dashboard" replace />;
	}

	if (onboarding || pathname.startsWith("/onboarding")) {
		return <Outlet />;
	}

	if (isFullscreenTabletopPath(pathname)) {
		return <Outlet />;
	}

	const loadErrorView = tableLoadErrorView({
		isLoadError: isDashboardLoadError,
		isDashboard: pathname.startsWith("/dashboard"),
		isCampaignDependentRoute,
		hasActiveTableData,
	});

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: só escuta o Esc que sobe dos controles do layout
		<div
			className="relative flex h-dvh overflow-hidden bg-sidebar"
			onKeyDown={(event) => {
				// Gaveta do celular: Esc fecha, como o toque fora dela.
				if (event.key === "Escape" && isSidebarOpen) setIsSidebarOpen(false);
			}}
		>
			<a
				href={`#${mainContentId}`}
				className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[300] focus:rounded-lg focus:border focus:border-primary/30 focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:font-bold focus:text-primary focus:shadow-lg"
			>
				Pular para o conteúdo
			</a>
			{/* Mobile Sidebar Overlay */}
			{isSidebarOpen && (
				<button
					type="button"
					aria-label="Fechar menu lateral"
					className="fixed inset-0 z-90 bg-background/80 md:hidden"
					onClick={() => setIsSidebarOpen(false)}
				/>
			)}

			{/* Lateral (ref. Efferd Dashboard 6, sidebar "inset"): sem fundo nem
			    borda própria, no tom de fora; o conteúdo é que vira o painel. */}
			<div
				className={cn(
					"fixed inset-y-0 left-0 z-100 flex flex-col overflow-hidden bg-sidebar transition-transform duration-150 md:relative md:z-0 md:flex md:translate-x-0",
					isSidebarOpen ? "translate-x-0" : "-translate-x-full",
				)}
			>
				<Sidebar
					// Na gaveta do celular a barra abre sempre inteira.
					isOpen={isSidebarOpen || !isSidebarCollapsed}
					onItemClick={() => {
						if (window.innerWidth < 768) {
							setIsSidebarOpen(false);
						}
					}}
				/>
			</div>

			{/* Conteúdo (Efferd Dashboard 6): encosta no topo, na direita e embaixo;
			    só o canto junto à sidebar arredonda (40px), com a borda feita por
			    uma sombra suave de 1px. */}
			<div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background md:rounded-tl-[2.5rem] md:shadow-[0_0_2.5px_1px_var(--border)]">
				<AppHeader
					isSidebarOpen={isSidebarOpen}
					onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
					isSidebarCollapsed={isSidebarCollapsed}
					onToggleCollapse={() => {
						const next = !isSidebarCollapsed;
						setIsSidebarCollapsed(next);
						window.localStorage.setItem(
							SIDEBAR_COLLAPSED_KEY,
							next ? "collapsed" : "open",
						);
					}}
				/>
				<main
					id={mainContentId}
					tabIndex={-1}
					aria-label="Conteúdo principal"
					data-shortcut-target="main-content"
					className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden bg-background scrollbar-none focus:outline-none"
				>
					{loadErrorView.showRetryNotice ? (
						// Falha de carga fora do painel: o mesmo aviso, com nova tentativa.
						<div className="mx-4 mt-4 sm:mx-6">
							<DashboardLoadErrorNotice onRetry={() => void retryBaseLoad()} />
						</div>
					) : (
						syncError &&
						!isLimitError &&
						// No painel, a falha de carga já tem o aviso único com "Tentar de novo".
						!(pathname.startsWith("/dashboard") && isDashboardLoadError) && (
							<SyncErrorBanner error={syncError} />
						)
					)}
					{/* Uma tela que quebra mostra o erro só aqui: sidebar e cabeçalho
					    ficam. Falha do próprio layout sobe para o GlobalError da raiz. */}
					<RouteErrorBoundary>
						{loadErrorView.hideContent ? null : <Outlet />}
					</RouteErrorBoundary>
				</main>
			</div>
			<LegacyWorldNamingGate />
			{/* Assistente da mesa (piloto): mesma UX do VTT, só campanha ativa na allowlist + mestre/editor */}
			<ShellAiChat />
			<CampaignImportDialog />
			{/* Convite para fixar na tela inicial: só aqui, depois do login e do onboarding. */}
			<InstallAppNotice />
			{showLimitDialog && (
				<UpgradeLimitDialog
					onDismiss={() => {
						if (syncError) {
							setDismissedLimitError(syncError);
						}
					}}
				/>
			)}
		</div>
	);
}

function UpgradeLimitDialog({ onDismiss }: { onDismiss: () => void }) {
	const titleId = useId();
	const descriptionId = useId();

	return (
		<div className="fixed inset-0 z-[200] flex items-center justify-center bg-background/70 px-4 py-6 backdrop-blur-sm">
			<div
				role="dialog"
				aria-modal="true"
				aria-labelledby={titleId}
				aria-describedby={descriptionId}
				className="relative w-full max-w-[460px] overflow-hidden rounded-2xl border border-border/70 bg-card text-foreground shadow-2xl shadow-black/20"
			>
				<button
					type="button"
					aria-label="Fechar aviso de upgrade"
					className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
					onClick={onDismiss}
				>
					<X className="h-4 w-4" />
				</button>

				<div className="px-6 pb-5 pt-6">
					<div className="flex items-start gap-4 pr-8">
						<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
							<Crown className="h-5 w-5" />
						</div>
						<div className="min-w-0">
							<p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
								Plano Free
							</p>
							<h2
								id={titleId}
								className="font-display mt-1 text-xl font-bold leading-tight tracking-tight text-foreground"
							>
								Limite de criações atingido
							</h2>
							<p
								id={descriptionId}
								className="mt-2 text-[13px] leading-relaxed text-muted-foreground"
							>
								Você usou os {FREE_CREATION_LIMIT} registros do plano gratuito.
								Com o Pro, seu grimório continua crescendo sem travar sua
								sessão.
							</p>
						</div>
					</div>

					<div className="mt-5 grid gap-2 rounded-xl border border-border/70 bg-background/55 p-3">
						<div className="flex items-center gap-2 text-[12px] font-medium">
							<CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
							<span>Crie personagens, fichas, NPCs e notas sem limite.</span>
						</div>
						<div className="flex items-center gap-2 text-[12px] font-medium">
							<CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
							<span>Mantenha suas campanhas e anotações sincronizadas.</span>
						</div>
					</div>
				</div>

				<div className="flex flex-col-reverse gap-2 border-t border-border/70 bg-background/50 px-6 py-4 sm:flex-row sm:justify-end">
					<Button
						type="button"
						variant="ghost"
						className="sm:min-w-28"
						onClick={onDismiss}
					>
						Agora não
					</Button>
					<Link
						to="/billing"
						search={{}}
						onClick={onDismiss}
						className={cn(
							buttonVariants({ variant: "default" }),
							"h-10 gap-2 px-4 font-bold sm:min-w-36",
						)}
					>
						Ver plano Pro
						<ArrowUpRight className="h-4 w-4" />
					</Link>
				</div>
			</div>
		</div>
	);
}

const SYNC_ERROR_FALLBACK =
	"Suas últimas mudanças podem não ter sido salvas. Confira a conexão e recarregue a página.";

function SyncErrorBanner({ error }: { error: string }) {
	return (
		<div
			role="alert"
			className="mx-4 mt-4 flex items-start gap-3 rounded-xl border border-border/70 bg-foreground/[0.03] px-4 py-3 text-[13px] sm:mx-6"
		>
			<AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
			<div>
				<p className="font-semibold text-foreground">Falha ao sincronizar</p>
				<p className="mt-0.5 leading-normal text-muted-foreground">
					{errorMessageForPeople(error, SYNC_ERROR_FALLBACK)}
				</p>
			</div>
		</div>
	);
}

function isCreationLimitError(error: string): boolean {
	return /limite de registros atingido/i.test(error);
}
