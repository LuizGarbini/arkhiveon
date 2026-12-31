import { Link } from "@tanstack/react-router";
import { Compass, Palette, WandSparkles } from "lucide-react";
import { DiscordDitherBackdrop } from "@/components/discord-dither-banner";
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
import { isDesignSystemEnabled } from "@/lib/feature-flags";
import { useLibraryPilot } from "@/lib/library/use-library-pilot";
import { useStorageContext } from "@/lib/storage/use-storage-context";
import { useRPGStore } from "@/lib/store";
import { getFactionsTabConfig } from "@/lib/systems";
import { cn } from "@/lib/utils";
import { AdminNavLink } from "./admin/admin-nav-link";
import { CampaignSwitcher } from "./campaign-switcher";
import { SidebarNav } from "./sidebar-nav";
import { StorageCard } from "./storage/storage-card";

const mesaItems = [
	{
		to: "/dashboard",
		label: "Dashboard",
		Icon: RpgDashboard,
		shortcut: "Alt+1",
	},
	{ to: "/characters", label: "Personagens", Icon: RpgHero, shortcut: "Alt+2" },
	{ to: "/quests", label: "Missões", Icon: RpgQuest, shortcut: "Alt+3" },
	{ to: "/family-tree", label: "Árvore", Icon: RpgLineage, shortcut: "Alt+4" },
	{ to: "/sessions", label: "Sessões", Icon: RpgSession, shortcut: "Alt+5" },
];

const systemItems = isDesignSystemEnabled()
	? [
			{ to: "/design-system", label: "Design System", Icon: Palette },
			{
				to: "/efeitos-de-magia",
				label: "Efeitos de magia",
				Icon: WandSparkles,
			},
		]
	: [];

interface SidebarProps {
	isOpen: boolean;
	onItemClick?: () => void;
}

export function Sidebar({ isOpen, onItemClick }: SidebarProps) {
	const isCollapsed = !isOpen;
	const storage = useStorageContext();

	const activeCampaignId = useRPGStore((s) => s.activeCampaignId);
	const campaigns = useRPGStore((s) => s.campaigns);
	const activeCampaign = campaigns.find((c) => c.id === activeCampaignId);
	const factionsTabConfig = getFactionsTabConfig(activeCampaign?.system);
	// O sistema da mesa vem das campanhas; até chegarem, o rótulo não cai no padrão.
	// No erro, o nome (o do cache ou o fallback da bandeira) fica visível.
	const worldLabelsPending = useRPGStore(
		(s) =>
			s.campaignLoadStatus !== "ready" &&
			(s.campaignLoadStatus !== "error" || s.isRetryingBase) &&
			(s.activeCampaignId !== null || !s.hasLoadedCampaigns),
	);
	// Piloto invisível: fora da allowlist o grupo Mundo fica idêntico.
	const libraryEnabled = useLibraryPilot(activeCampaignId) === true;

	const dynamicWorldItems = [
		{ to: "/world", label: "Visão geral", Icon: RpgWorld },
		{ to: "/npcs", label: "NPCs", Icon: RpgParty, shortcut: "Alt+5" },
		{
			to: "/factions",
			label: factionsTabConfig.label,
			Icon: RpgBanner,
			labelPending: worldLabelsPending,
		},
		{ to: "/news", label: "Mural", Icon: RpgNoticeBoard },
		{ to: "/items", label: "Itens", Icon: RpgChest, shortcut: "Alt+6" },
		{ to: "/locations", label: "Locais", Icon: RpgMap, shortcut: "Alt+7" },
		{ to: "/lore", label: "Lore", Icon: RpgTome, shortcut: "Alt+8" },
		...(libraryEnabled
			? [{ to: "/library", label: "Biblioteca", Icon: RpgLibrary }]
			: []),
		{ to: "/images", label: "Imagens", Icon: RpgGallery },
	];

	// Estrutura do Efferd Dashboard 6: marca discreta no topo, seletor em
	// botão de 48px, grupos colados (8px de respiro cada) e, no rodapé, um
	// cartão de novidade seguido de links pequenos.
	return (
		<aside
			className={`flex h-full shrink-0 flex-col overflow-hidden bg-transparent transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
				isOpen ? "w-[256px]" : "w-[72px]"
			}`}
		>
			<div className="flex h-full flex-col p-1">
				{/* Marca no tamanho do Arkhiveon atual: símbolo de 28px e nome na fonte da marca */}
				<div
					className={cn(
						"flex gap-1 p-2",
						isCollapsed
							? "flex-col items-center"
							: "items-center justify-between",
					)}
				>
					<Link
						to="/dashboard"
						onClick={onItemClick}
						aria-label="Ir para a visão inicial (Dashboard)"
						className={cn(
							"group flex h-12 min-w-0 items-center gap-2 rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
							isCollapsed ? "justify-center" : "justify-start px-2.5",
						)}
					>
						<img
							src="/favicon.svg"
							alt=""
							className="size-7 shrink-0"
							draggable={false}
						/>
						{!isCollapsed && (
							<span className="font-display min-w-0 truncate text-base leading-none font-bold tracking-[0.06em] text-foreground">
								Arkhiveon
							</span>
						)}
					</Link>
				</div>

				<div className="p-2">
					<CampaignSwitcher
						isCollapsed={isCollapsed}
						onOpenForm={onItemClick}
					/>
				</div>

				{/* Grupos */}
				<div className="sidebar-scroll-hint flex flex-1 flex-col overflow-y-auto scrollbar-none">
					<div className="p-2">
						<SidebarNav
							title="Mesa"
							isCollapsed={isCollapsed}
							items={
								activeCampaignId
									? [
											mesaItems[0],
											{
												to: `/campaigns/${activeCampaignId}/vtt`,
												label: "Mesa de jogo",
												Icon: Compass,
											},
											...mesaItems.slice(1),
										]
									: mesaItems
							}
							onItemClick={onItemClick}
						/>
					</div>
					<div className="p-2">
						<SidebarNav
							title="Mundo"
							isCollapsed={isCollapsed}
							items={dynamicWorldItems}
							onItemClick={onItemClick}
						/>
					</div>
				</div>

				{/* Rodapé: cartão + links pequenos (ref. "What's new" / Help Center) */}
				<div className="mt-auto flex flex-col gap-2 p-2">
					{isCollapsed ? null : (
						<a
							href="https://discord.gg/64jBCNfzvd"
							target="_blank"
							rel="noopener noreferrer"
							aria-label="Entrar no Discord do Arkhiveon"
							className="group relative block select-none overflow-hidden rounded-[10px] border border-primary/30 bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
						>
							<DiscordDitherBackdrop />
							<div className="relative z-[2] flex flex-col gap-1 p-3">
								<span className="text-[10px] font-light uppercase text-white/70">
									Comunidade
								</span>
								<p className="text-xs font-medium text-white">
									Discord do Arkhiveon
								</p>
								<span className="text-[10px] text-white/75">
									Fichas, mapas e dúvidas de outras mesas.
								</span>
								<span className="mt-1 inline-flex h-7 w-fit items-center text-xs font-medium text-white underline-offset-4 [@media(hover:hover)]:group-hover:underline">
									Entrar
								</span>
							</div>
						</a>
					)}
					<div className="flex flex-col">
						<AdminNavLink isCollapsed={isCollapsed} onNavigate={onItemClick} />
						{systemItems.map(({ to, label, Icon }) => (
							<Link
								key={to}
								to={to}
								onClick={onItemClick}
								title={isCollapsed ? label : undefined}
								className={cn(
									"flex h-7 items-center gap-2 rounded-lg text-xs font-medium text-muted-foreground transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring [@media(hover:hover)]:hover:bg-sidebar-accent/60 [@media(hover:hover)]:hover:text-foreground",
									isCollapsed ? "justify-center" : "px-[11px]",
								)}
							>
								<Icon className="size-3.5 shrink-0" />
								{isCollapsed ? null : <span>{label}</span>}
							</Link>
						))}
						<StorageCard
							context={storage}
							isCollapsed={isCollapsed}
							onNavigate={onItemClick}
						/>
					</div>
				</div>
			</div>
		</aside>
	);
}
