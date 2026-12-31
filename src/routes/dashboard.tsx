import { createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense, useMemo, useState } from "react";
import { ActivityFeed } from "@/components/activity-feed";
import { DashboardActiveQuests } from "@/components/dashboard/dashboard-active-quests";
import { selectDashboardDataStatus } from "@/components/dashboard/dashboard-count-status";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { DashboardKeyNpcs } from "@/components/dashboard/dashboard-key-npcs";
import { DashboardLatestSession } from "@/components/dashboard/dashboard-latest-session";
import { DashboardPartyRoster } from "@/components/dashboard/dashboard-party-roster";
import { DashboardQuickActions } from "@/components/dashboard/dashboard-quick-actions";
import { DashboardQuickNav } from "@/components/dashboard/dashboard-quick-nav";
import { DashboardQuickVault } from "@/components/dashboard/dashboard-quick-vault";
import { DashboardTableEntry } from "@/components/dashboard/dashboard-table-entry";
import { RpgTome } from "@/components/icons/rpg-icons";
import { buttonVariants } from "@/components/ui/button";
import {
	isCampaignLoadPending,
	needsAppOnboarding,
} from "@/lib/campaign-bootstrap";
import { latestSession } from "@/lib/sessions";
import { useActiveCampaignRole, useRPGStore } from "@/lib/store";
import { useVisibleWorldEntities } from "@/lib/worldbuilding/hooks";

// A janela de convite é o formulário inteiro da campanha: só baixa ao abrir.
const CampaignForm = lazy(() =>
	import("@/components/campaign-form").then((m) => ({
		default: m.CampaignForm,
	})),
);

export const Route = createFileRoute("/dashboard")({
	component: Dashboard,
});

function Dashboard() {
	const characters = useRPGStore((s) => s.characters);
	const npcs = useRPGStore((s) => s.npcs);
	const sessions = useRPGStore((s) => s.sessions);
	const items = useRPGStore((s) => s.items);
	const locations = useRPGStore((s) => s.locations);
	const lores = useRPGStore((s) => s.lores);
	const quests = useRPGStore((s) => s.quests || []);
	const factions = useRPGStore((s) => s.factions || []);
	const visibleNpcs = useVisibleWorldEntities(npcs);
	const visibleItems = useVisibleWorldEntities(items);
	const visibleLocations = useVisibleWorldEntities(locations);
	const visibleLores = useVisibleWorldEntities(lores);
	const hasAuthoritativeCampaignSnapshot = useRPGStore(
		(s) => s.hasLoadedCampaigns,
	);
	const campaignLoadStatus = useRPGStore((s) => s.campaignLoadStatus);

	const campaigns = useRPGStore((s) => s.campaigns);
	const activeCampaignId = useRPGStore((s) => s.activeCampaignId);
	const activeCampaign = useMemo(
		() => campaigns.find((c) => c.id === activeCampaignId),
		[campaigns, activeCampaignId],
	);
	const [showInviteDialog, setShowInviteDialog] = useState(false);
	const activeCampaignRole = useActiveCampaignRole();
	const isViewer = activeCampaignRole === "viewer";

	const counts = useMemo(
		() => ({
			characters: characters.length,
			npcs: visibleNpcs.length,
			sessions: sessions.length,
			items: visibleItems.length,
			locations: visibleLocations.length,
			lores: visibleLores.length,
			quests: quests.length,
			factions: factions.length,
		}),
		[
			characters.length,
			visibleItems.length,
			visibleLocations.length,
			visibleLores.length,
			visibleNpcs.length,
			sessions.length,
			quests.length,
			factions.length,
		],
	);

	const countStatus = useRPGStore(selectDashboardDataStatus);
	const isBaseLoadSlow = useRPGStore((s) => s.isBaseLoadSlow);
	// Seções mostram skeleton (não estado vazio/CTA) até os dados da mesa chegarem.
	const isLoading = countStatus === "loading";
	// Falha global: um aviso no topo; seções ficam neutras (sem vazio/CTA/0).
	const isUnavailable = countStatus === "error";
	const retryBaseLoad = useRPGStore((s) => s.retryBaseLoad);
	const activityLoadError = useRPGStore((s) => s.activityLoadError);
	const isLoadingActivity = useRPGStore((s) => s.isLoadingActivity);
	const retryActivity = useRPGStore((s) => s.retryActivity);

	const lastSession = useMemo(() => latestSession(sessions), [sessions]);

	// Campanhas ainda chegando: o próprio painel em skeleton (sem tela de
	// texto "Carregando grimório..."); só decide onboarding com dado real.
	const campaignsPending =
		!hasAuthoritativeCampaignSnapshot &&
		isCampaignLoadPending(campaignLoadStatus);

	if (
		!campaignsPending &&
		(campaigns.length === 0 ||
			needsAppOnboarding({
				campaignLoadStatus,
				campaignCount: campaigns.length,
			}))
	) {
		return null;
	}

	return (
		<div className="relative mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
			<DashboardTableEntry campaignId={activeCampaignId} isViewer={isViewer} />

			{/* Operational Header */}
			<DashboardHeader
				activeCampaign={activeCampaign}
				campaignRole={activeCampaignRole}
				isViewer={isViewer}
				counts={counts}
				countStatus={countStatus}
				hasCampaignSnapshot={hasAuthoritativeCampaignSnapshot}
				isBaseLoadSlow={isBaseLoadSlow}
				onRetryBaseLoad={() => void retryBaseLoad()}
			/>

			{/* Ordem Paranormal: atalho em tom neutro, sem banner colorido */}
			{activeCampaign?.system === "ordem" && (
				<section className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
					<div className="min-w-0">
						<h3 className="font-display text-sm font-bold text-foreground">
							Central de Investigação Paranormal
						</h3>
						<p className="mt-0.5 text-xs text-muted-foreground">
							Suplementos oficiais, mapas de combate com grid, bestiário de
							ameaças e trilhas sonoras.
						</p>
					</div>
					<Link
						to="/arquivos-secretos"
						className={buttonVariants({
							variant: "outline",
							className: "min-h-11 w-full gap-2 text-xs sm:w-auto",
						})}
					>
						<RpgTome className="h-4 w-4" />
						Abrir Arquivos Secretos
					</Link>
				</section>
			)}

			{/* Bento Operational Workspace Layout */}
			<div className="dashboard-overview grid grid-cols-1 gap-5 lg:grid-cols-12">
				{/* Primary Column (Left) */}
				<div className="flex min-w-0 flex-col gap-5 lg:col-span-8 @container">
					<DashboardLatestSession
						lastSession={lastSession}
						sessionCount={sessions.length}
						isViewer={isViewer}
						isLoading={isLoading}
						isUnavailable={isUnavailable}
					/>

					<DashboardActiveQuests
						quests={quests}
						isViewer={isViewer}
						isUnavailable={isUnavailable}
					/>

					<DashboardPartyRoster
						characters={characters}
						isViewer={isViewer}
						isLoading={isLoading}
						isUnavailable={isUnavailable}
					/>

					<div className="grid min-w-0 gap-5 @min-[44rem]:grid-cols-2">
						<DashboardKeyNpcs
							npcs={visibleNpcs}
							isViewer={isViewer}
							isLoading={isLoading}
							isUnavailable={isUnavailable}
						/>

						<DashboardQuickVault
							items={visibleItems}
							isViewer={isViewer}
							isLoading={isLoading}
							isUnavailable={isUnavailable}
						/>
					</div>
				</div>

				{/* Secondary Column (Right / Sidebar) */}
				<div className="flex min-w-0 flex-col gap-5 lg:col-span-4">
					<DashboardQuickActions
						activeCampaign={activeCampaign}
						campaignRole={activeCampaignRole}
						isViewer={isViewer}
						onInviteClick={() => setShowInviteDialog(true)}
						isLoading={isLoading}
						isUnavailable={isUnavailable}
					/>

					<DashboardQuickNav counts={counts} countStatus={countStatus} />

					<ActivityFeed
						limit={4}
						isLoading={isLoading || isLoadingActivity}
						isUnavailable={isUnavailable}
						loadError={activityLoadError}
						onRetry={() => void retryActivity()}
					/>
				</div>
			</div>

			{showInviteDialog && activeCampaign && (
				<Suspense fallback={null}>
					<CampaignForm
						open={showInviteDialog}
						onOpenChange={setShowInviteDialog}
						campaign={activeCampaign}
						defaultTab="members"
					/>
				</Suspense>
			)}
		</div>
	);
}
