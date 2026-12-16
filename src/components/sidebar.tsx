import { Link } from "@tanstack/react-router";
import {
	BookOpen,
	Compass,
	GitFork,
	Globe2,
	House,
	Images,
	LibraryBig,
	Map as MapIcon,
	Newspaper,
	Package,
	Palette,
	Scroll,
	ScrollText,
	User,
	Users,
	WandSparkles,
} from "lucide-react";
import { isDesignSystemEnabled } from "@/lib/feature-flags";
import { useLibraryPilot } from "@/lib/library/use-library-pilot";
import { useStorageContext } from "@/lib/storage/use-storage-context";
import { useRPGStore } from "@/lib/store";
import { getFactionsTabConfig } from "@/lib/systems";
import { cn } from "@/lib/utils";
import { CampaignSwitcher } from "./campaign-switcher";
import { SidebarNav } from "./sidebar-nav";
import { StorageCard } from "./storage/storage-card";

const mesaItems = [
	{ to: "/dashboard", label: "Dashboard", Icon: House, shortcut: "Alt+1" },
	{ to: "/characters", label: "Personagens", Icon: User, shortcut: "Alt+2" },
	{ to: "/quests", label: "Missões", Icon: Scroll, shortcut: "Alt+3" },
	{ to: "/family-tree", label: "Árvore", Icon: GitFork, shortcut: "Alt+4" },
	{ to: "/sessions", label: "Sessões", Icon: ScrollText, shortcut: "Alt+5" },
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
		{ to: "/world", label: "Visão geral", Icon: Globe2 },
		{ to: "/npcs", label: "NPCs", Icon: Users, shortcut: "Alt+5" },
		{
			to: "/factions",
			label: factionsTabConfig.label,
			Icon: factionsTabConfig.Icon,
			labelPending: worldLabelsPending,
		},
		{ to: "/news", label: "Mural", Icon: Newspaper },
		{ to: "/items", label: "Itens", Icon: Package, shortcut: "Alt+6" },
		{ to: "/locations", label: "Locais", Icon: MapIcon, shortcut: "Alt+7" },
		{ to: "/lore", label: "Lore", Icon: BookOpen, shortcut: "Alt+8" },
		...(libraryEnabled
			? [{ to: "/library", label: "Biblioteca", Icon: LibraryBig }]
			: []),
		{ to: "/images", label: "Imagens", Icon: Images },
	];

	return (
		<aside
			className={`flex h-full shrink-0 flex-col overflow-hidden bg-transparent motion-reduce:transition-none transition-[width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
				isOpen ? "w-[256px]" : "w-[72px]"
			}`}
		>
			<div className="flex h-full flex-col">
				{/* Brand & Switcher */}
				<div className={cn("py-3", isCollapsed ? "px-3" : "px-4")}>
					<Link
						to="/dashboard"
						onClick={onItemClick}
						aria-label="Ir para a visão inicial (Dashboard)"
						className={cn(
							"mb-3 flex min-h-[44px] select-none items-center rounded-lg transition-colors duration-150 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100",
							isCollapsed ? "justify-center" : "gap-2.5 px-2",
						)}
					>
						<img
							src="/favicon.svg"
							alt=""
							className="size-7 shrink-0"
							draggable={false}
						/>
						{!isCollapsed && (
							<span className="font-display text-base font-bold tracking-wide text-foreground">
								Arkhiveon
							</span>
						)}
					</Link>

					<CampaignSwitcher
						isCollapsed={isCollapsed}
						onOpenForm={onItemClick}
					/>
				</div>

				{/* Nav Sections */}
				<div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-3 py-2">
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
					<SidebarNav
						title="Mundo"
						isCollapsed={isCollapsed}
						items={dynamicWorldItems}
						onItemClick={onItemClick}
					/>
					{systemItems.length > 0 ? (
						<SidebarNav
							title="Sistema"
							isCollapsed={isCollapsed}
							items={systemItems}
							onItemClick={onItemClick}
						/>
					) : null}
				</div>

				{/* Card compacto de cota (U1). */}
				<div className={cn("mt-auto", isCollapsed ? "p-2" : "px-3 py-2")}>
					<StorageCard
						context={storage}
						isCollapsed={isCollapsed}
						onNavigate={onItemClick}
					/>
				</div>
			</div>
		</aside>
	);
}
