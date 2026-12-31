import {
	Check,
	ChevronsUpDown,
	Globe2,
	Pencil,
	Plus,
	Trash2,
	UserPlus,
} from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/lib/auth";
import { useRPGStore } from "@/lib/store";
import type { Campaign, MembershipRole } from "@/lib/store/types";
import { cn } from "@/lib/utils";
import { useActiveWorld } from "@/lib/worldbuilding/hooks";
import {
	countOwnedWorlds,
	maxOwnedWorlds,
	worldLimitError,
} from "@/lib/worldbuilding/plan-limits";
import { isSharedWorld } from "@/lib/worldbuilding/shared-world";
import { selectDashboardDataStatus } from "./dashboard/dashboard-count-status";
import { Button } from "./ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "./ui/dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Skeleton } from "./ui/skeleton";
import { WorldForm } from "./world-form";

// O formulário de campanha (abas, membros, exportação) só baixa quando o menu
// abre: quem só navega não paga por ele na entrada do app.
const loadCampaignForm = () => import("./campaign-form");
const CampaignForm = lazy(() =>
	loadCampaignForm().then((m) => ({ default: m.CampaignForm })),
);

/** Papel como texto discreto: sem cor por papel (nada de selo amarelo). */
function RoleBadge({ role }: { role: MembershipRole | undefined }) {
	const label =
		role === "owner" ? "Mestre" : role === "editor" ? "Co-Mestre" : "Jogador";
	return (
		<span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md bg-foreground/[0.06] px-1.5 py-px text-[11px] font-medium text-muted-foreground">
			{label}
		</span>
	);
}

interface CampaignSwitcherProps {
	/** No celular, o menu lateral fica por cima das janelas: feche-o. */
	onOpenForm?: () => void;
	isCollapsed: boolean;
}

function campaignInitials(name: string): string {
	return name
		.split(/\s+/)
		.map((word) => word[0])
		.join("")
		.toUpperCase()
		.slice(0, 2);
}

/**
 * Avatares das mesas: o matiz ainda distingue uma mesa da outra, mas com
 * croma baixo, para a lateral não virar um arco-íris.
 */
const CAMPAIGN_COLORS = [
	"from-[oklch(0.46_0.07_290)] to-[oklch(0.36_0.06_290)]",
	"from-[oklch(0.46_0.05_190)] to-[oklch(0.36_0.04_190)]",
	"from-[oklch(0.46_0.05_250)] to-[oklch(0.36_0.04_250)]",
	"from-[oklch(0.46_0.05_330)] to-[oklch(0.36_0.04_330)]",
	"from-[oklch(0.46_0.04_150)] to-[oklch(0.36_0.03_150)]",
	"from-[oklch(0.46_0.03_270)] to-[oklch(0.36_0.02_270)]",
];

function colorForIndex(index: number): string {
	return CAMPAIGN_COLORS[index % CAMPAIGN_COLORS.length];
}

export function CampaignSwitcher({
	isCollapsed,
	onOpenForm,
}: CampaignSwitcherProps) {
	const { user } = useAuth();
	const campaigns = useRPGStore((state) => state.campaigns);
	const worlds = useRPGStore((state) => state.worlds);
	const activeCampaignId = useRPGStore((state) => state.activeCampaignId);
	const isMesaLoading = useRPGStore(
		(state) => selectDashboardDataStatus(state) === "loading",
	);
	const isMesaError = useRPGStore(
		(state) => selectDashboardDataStatus(state) === "error",
	);
	// Primeira carga sem campanhas em cache: nome e mundo viram barra curta,
	// nunca "Sem campanha" / "Selecione um Mundo" antes do dado real.
	const campaignsPending = useRPGStore(
		(state) =>
			!state.hasLoadedCampaigns &&
			(state.campaignLoadStatus === "idle" ||
				state.campaignLoadStatus === "loading"),
	);
	const switchCampaign = useRPGStore((state) => state.switchCampaign);
	const switchWorld = useRPGStore((state) => state.switchWorld);
	const deleteCampaign = useRPGStore((state) => state.deleteCampaign);
	const deleteWorld = useRPGStore((state) => state.deleteWorld);
	const userPlan = useRPGStore((state) => state.userPlan);
	const activeWorld = useActiveWorld();
	const sharedWorldIds = useMemo(
		() =>
			new Set(
				worlds
					.filter((world) => isSharedWorld(world, campaigns, user?.id))
					.map((world) => world.id),
			),
		[worlds, campaigns, user?.id],
	);
	const isActiveWorldShared = activeWorld
		? sharedWorldIds.has(activeWorld.id)
		: false;
	const toast = useToast();
	const [isOpen, setIsOpen] = useState(false);
	const [showCampaignForm, setShowCampaignForm] = useState(false);
	const [campaignFormSession, setCampaignFormSession] = useState(0);
	const [campaignWorldPreset, setCampaignWorldPreset] = useState<
		string | undefined
	>(undefined);
	const [showWorldForm, setShowWorldForm] = useState(false);
	const [worldToEdit, setWorldToEdit] = useState<
		(typeof worlds)[number] | null
	>(null);
	const [worldToDelete, setWorldToDelete] = useState<string | null>(null);
	const [isDeletingWorld, setIsDeletingWorld] = useState(false);
	const [isDeletingCampaign, setIsDeletingCampaign] = useState(false);
	const [campaignToDelete, setCampaignToDelete] = useState<string | null>(null);
	const [campaignToEdit, setCampaignToEdit] = useState<Campaign | null>(null);
	// Fica montado depois da primeira edição para a janela fechar animando.
	const [editFormRequested, setEditFormRequested] = useState(false);
	const [campaignEditTab, setCampaignEditTab] = useState<"general" | "members">(
		"general",
	);
	const isMobile = useIsMobileSidebar();

	const activeCampaign = campaigns.find(
		(campaign) => campaign.id === activeCampaignId,
	);
	const activeIndex = campaigns.findIndex(
		(campaign) => campaign.id === activeCampaignId,
	);

	function openCampaignForm(worldId?: string) {
		setCampaignWorldPreset(worldId);
		setCampaignFormSession((session) => session + 1);
		setIsOpen(false);
		onOpenForm?.();
		setShowCampaignForm(true);
	}

	function openWorldForm() {
		if (countOwnedWorlds(worlds, user?.id) >= maxOwnedWorlds(userPlan)) {
			toast.error({
				title: "Limite atingido",
				description: worldLimitError(userPlan),
			});
			return;
		}
		setIsOpen(false);
		setShowWorldForm(true);
	}

	async function handleDelete() {
		if (!campaignToDelete || isDeletingCampaign) return;
		setIsDeletingCampaign(true);
		try {
			await deleteCampaign(campaignToDelete);
			setCampaignToDelete(null);
		} catch (err) {
			const technical =
				err instanceof Error ? err.message : "erro desconhecido";
			console.error("Falha ao excluir campanha:", technical);
			toast.error({
				title: "Erro ao excluir campanha",
				description: "Não foi possível excluir a campanha. Tente de novo.",
				noBlur: true,
				closeTouch: true,
				aboveOverlay: true,
			});
		} finally {
			setIsDeletingCampaign(false);
		}
	}

	async function handleDeleteWorld() {
		if (!worldToDelete || isDeletingWorld) return;
		setIsDeletingWorld(true);
		try {
			await deleteWorld(worldToDelete);
			setWorldToDelete(null);
			toast.success({
				title: "Mundo excluído",
				description: "O Mundo foi removido com sucesso.",
			});
		} catch (err) {
			toast.error({
				title: "Erro ao excluir Mundo",
				description:
					err instanceof Error
						? err.message
						: "Não foi possível excluir o Mundo.",
			});
		} finally {
			setIsDeletingWorld(false);
		}
	}

	return (
		<>
			<DropdownMenu
				open={isOpen}
				onOpenChange={(open) => {
					if (open) void loadCampaignForm();
					setIsOpen(open);
				}}
			>
				<DropdownMenuTrigger
					className={cn(
						"flex min-h-[54px] w-full items-center overflow-hidden rounded-lg border border-sidebar-border bg-sidebar-accent/40 transition-[background-color,padding] duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring [@media(hover:hover)]:hover:bg-sidebar-accent",
						isCollapsed ? "justify-center p-1.5" : "justify-start gap-3 p-2",
					)}
					aria-label="Trocar Mundo ou campanha"
				>
					<div
						className={cn(
							"flex size-9 shrink-0 items-center justify-center rounded-xl bg-linear-to-br text-[10px] font-bold text-white",
							colorForIndex(activeIndex >= 0 ? activeIndex : 0),
						)}
					>
						{activeCampaign ? (
							campaignInitials(activeCampaign.name)
						) : (
							<Globe2 className="h-4 w-4" />
						)}
					</div>
					<div
						className={cn(
							"flex min-w-0 flex-1 flex-col overflow-hidden text-left leading-tight transition-[max-width,opacity,transform] duration-300",
							isCollapsed
								? "max-w-0 -translate-x-2 opacity-0"
								: "max-w-36 translate-x-0 opacity-100",
						)}
					>
						<div className="flex min-w-0 items-center gap-1.5">
							<span className="truncate text-[13px] font-bold text-foreground">
								{activeCampaign?.name ??
									(campaignsPending ? (
										<Skeleton
											role="status"
											aria-label="Carregando campanha"
											className="dashboard-skeleton inline-block h-[0.7em] w-20 align-middle"
										/>
									) : (
										"Sem campanha"
									))}
							</span>
							{activeCampaign &&
								(isMesaLoading ? (
									<Skeleton
										role="status"
										aria-label="Carregando papel na mesa"
										className="dashboard-skeleton h-3.5 w-10 shrink-0 rounded-full"
									/>
								) : isMesaError ? null : (
									<RoleBadge role={activeCampaign.myRole} />
								))}
						</div>
						<span className="truncate text-[10px] text-muted-foreground">
							{activeWorld ? (
								activeWorld.name
							) : (isMesaLoading && activeCampaignId) || campaignsPending ? (
								<Skeleton
									role="status"
									aria-label="Carregando mundo"
									className="dashboard-skeleton mt-0.5 inline-block h-2.5 w-16 align-middle"
								/>
							) : isMesaError && activeCampaignId ? (
								<span data-testid="unavailable-value">
									<span aria-hidden="true">—</span>
									<span className="sr-only">Mundo indisponível</span>
								</span>
							) : (
								"Selecione um Mundo"
							)}
						</span>
						{isActiveWorldShared && (
							<span className="truncate text-[10px] text-muted-foreground">
								Mundo compartilhado
							</span>
						)}
					</div>
					<ChevronsUpDown
						className={cn(
							"h-3.5 shrink-0 text-muted-foreground transition-[opacity,width] duration-300",
							isCollapsed ? "w-0 opacity-0" : "w-3.5 opacity-100",
						)}
					/>
				</DropdownMenuTrigger>
				<DropdownMenuContent
					side={isMobile ? "bottom" : "right"}
					align="start"
					sideOffset={8}
					positionerClassName={isMobile ? "z-[160]" : undefined}
					className={cn(
						"max-h-[min(520px,calc(100vh-6rem))] w-80 overflow-y-auto p-1.5 shadow-2xl",
						isMobile && "w-[calc(100vw-1.5rem)] max-w-sm",
					)}
				>
					{/* Seção de Mundos */}
					<DropdownMenuGroup>
						<div className="flex items-center justify-between px-2 py-1.5">
							<span className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
								Mundos ({worlds.length})
							</span>
							<button
								type="button"
								onClick={(event) => {
									event.preventDefault();
									openWorldForm();
								}}
								className="flex items-center gap-1 text-[10px] font-bold text-sky-400 hover:underline"
							>
								<Plus className="h-3 w-3" /> Novo
							</button>
						</div>
						<div className="space-y-0.5">
							{worlds.map((world) => {
								const isSelected = world.id === activeWorld?.id;
								return (
									<div
										key={world.id}
										className={cn(
											"group/item flex items-center justify-between rounded-xl px-2 py-1.5 transition-colors",
											isSelected
												? "bg-sky-500/15 border border-sky-500/30 text-sky-200"
												: "border border-transparent text-muted-foreground [@media(hover:hover)]:hover:border-border [@media(hover:hover)]:hover:bg-foreground/10 [@media(hover:hover)]:hover:text-foreground",
										)}
									>
										<button
											type="button"
											onClick={() => {
												void switchWorld(world.id);
												setIsOpen(false);
											}}
											className="flex min-w-0 flex-1 items-center gap-2 text-left"
										>
											<Globe2
												className={cn(
													"h-3.5 w-3.5 shrink-0",
													isSelected ? "text-sky-300" : "text-muted-foreground",
												)}
											/>
											<span className="min-w-0 flex-1 truncate text-[12px] font-medium">
												{world.name}
											</span>
											{sharedWorldIds.has(world.id) && (
												<span className="shrink-0 text-[10px] text-muted-foreground">
													Mundo compartilhado
												</span>
											)}
											{isSelected && (
												<Check className="h-3.5 w-3.5 text-sky-400 shrink-0" />
											)}
										</button>

										{world.ownerUserId === user?.id && (
											<div className="flex items-center gap-0.5 pl-1">
												<button
													type="button"
													onClick={(event) => {
														event.preventDefault();
														event.stopPropagation();
														setWorldToEdit(world);
													}}
													aria-label={`Editar nome do Mundo ${world.name}`}
													className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-primary/10 hover:text-primary"
												>
													<Pencil className="h-3 w-3" />
												</button>
												{!world.isDefault && (
													<button
														type="button"
														onClick={(event) => {
															event.preventDefault();
															event.stopPropagation();
															setWorldToDelete(world.id);
														}}
														aria-label={`Excluir Mundo ${world.name}`}
														className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
													>
														<Trash2 className="h-3 w-3" />
													</button>
												)}
											</div>
										)}
									</div>
								);
							})}
						</div>
					</DropdownMenuGroup>

					<DropdownMenuSeparator className="my-1.5" />

					{/* Seção de Campanhas */}
					<DropdownMenuGroup>
						<div className="flex items-center justify-between px-2 py-1.5">
							<span className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
								Minhas Campanhas ({campaigns.length})
							</span>
							<button
								type="button"
								onClick={(event) => {
									event.preventDefault();
									openCampaignForm();
								}}
								className="flex items-center gap-1 text-[10px] font-bold text-primary hover:underline"
							>
								<Plus className="h-3 w-3" /> Nova
							</button>
						</div>

						<div className="space-y-1">
							{campaigns.map((campaign) => {
								const isSelected = campaign.id === activeCampaignId;
								const index = campaigns.findIndex((c) => c.id === campaign.id);
								const campaignWorld = worlds.find(
									(w) => w.id === campaign.worldId,
								);

								return (
									<div
										key={campaign.id}
										className={cn(
											"group/item flex items-center justify-between rounded-xl p-1.5 transition-colors",
											isSelected
												? "bg-primary/15 border border-primary/30"
												: "border border-transparent [@media(hover:hover)]:hover:border-border [@media(hover:hover)]:hover:bg-foreground/10",
										)}
									>
										<button
											type="button"
											onClick={() => {
												void switchCampaign(campaign.id);
												setIsOpen(false);
											}}
											className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
										>
											<div
												className={cn(
													"flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-linear-to-br text-[9px] font-bold text-white shadow-xs",
													colorForIndex(index),
												)}
											>
												{campaignInitials(campaign.name)}
											</div>
											<div className="min-w-0 flex-1">
												<div className="flex min-w-0 items-center gap-1.5">
													<span className="truncate text-[12px] font-semibold text-foreground">
														{campaign.name}
													</span>
													<RoleBadge role={campaign.myRole} />
												</div>
												{campaignWorld && (
													<span className="block truncate text-[10px] text-muted-foreground">
														{campaignWorld.name}
													</span>
												)}
											</div>
											{isSelected && (
												<Check className="h-3.5 w-3.5 text-primary shrink-0" />
											)}
										</button>

										{campaign.myRole === "owner" && (
											<div className="flex items-center pr-0.5">
												<button
													type="button"
													onClick={(event) => {
														event.preventDefault();
														event.stopPropagation();
														setIsOpen(false);
														setEditFormRequested(true);
														setCampaignToEdit(campaign);
														onOpenForm?.();
														setCampaignEditTab("members");
													}}
													aria-label={`Gerenciar jogadores de ${campaign.name}`}
													className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-primary/10 hover:text-primary"
												>
													<UserPlus className="h-3.5 w-3.5" />
												</button>
												<button
													type="button"
													onClick={(event) => {
														event.preventDefault();
														event.stopPropagation();
														setIsOpen(false);
														setEditFormRequested(true);
														setCampaignToEdit(campaign);
														onOpenForm?.();
														setCampaignEditTab("general");
													}}
													aria-label={`Editar campanha ${campaign.name}`}
													className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-primary/10 hover:text-primary"
												>
													<Pencil className="h-3.5 w-3.5" />
												</button>
												{campaigns.length > 1 && (
													<button
														type="button"
														onClick={(event) => {
															event.preventDefault();
															event.stopPropagation();
															setIsOpen(false);
															setCampaignToDelete(campaign.id);
														}}
														aria-label={`Excluir campanha ${campaign.name}`}
														className="flex h-7 w-7 items-center justify-center rounded-md text-destructive/70 hover:bg-destructive/10 hover:text-destructive"
													>
														<Trash2 className="h-3.5 w-3.5" />
													</button>
												)}
											</div>
										)}
									</div>
								);
							})}

							{campaigns.length === 0 && (
								<p className="px-2 py-3 text-center text-[11px] text-muted-foreground">
									Nenhuma campanha encontrada.
								</p>
							)}
						</div>
					</DropdownMenuGroup>
				</DropdownMenuContent>
			</DropdownMenu>

			{campaignFormSession > 0 && (
				<Suspense fallback={null}>
					<CampaignForm
						key={campaignFormSession}
						open={showCampaignForm}
						onOpenChange={setShowCampaignForm}
						defaultWorldId={campaignWorldPreset}
					/>
				</Suspense>
			)}
			<WorldForm
				open={showWorldForm}
				onOpenChange={setShowWorldForm}
				onCreated={(worldId) => {
					toast.success({
						title: "Mundo criado",
						action: {
							label: "Criar campanha neste mundo",
							onClick: () => openCampaignForm(worldId),
						},
					});
				}}
			/>
			<WorldForm
				open={!!worldToEdit}
				onOpenChange={(open) => !open && setWorldToEdit(null)}
				world={worldToEdit}
			/>
			{editFormRequested && (
				<Suspense fallback={null}>
					<CampaignForm
						open={!!campaignToEdit}
						onOpenChange={(open) => !open && setCampaignToEdit(null)}
						campaign={campaignToEdit}
						defaultTab={campaignEditTab}
					/>
				</Suspense>
			)}

			<Dialog
				open={!!campaignToDelete}
				onOpenChange={(open) => !open && setCampaignToDelete(null)}
			>
				<DialogContent
					className="z-200"
					overlayClassName="z-200"
					closeButtonSize="icon-touch"
				>
					<DialogHeader>
						<DialogTitle>Excluir Campanha?</DialogTitle>
						<DialogDescription>
							Isso removerá a campanha e todos os dados associados. Esta ação é
							definitiva e não pode ser desfeita.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button
							variant="ghost"
							size="touch"
							onClick={() => setCampaignToDelete(null)}
						>
							Cancelar
						</Button>
						<Button
							onClick={handleDelete}
							variant="destructive"
							size="touch"
							loading={isDeletingCampaign}
							loadingText="Excluindo..."
						>
							Excluir
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog
				open={!!worldToDelete}
				onOpenChange={(open) => !open && setWorldToDelete(null)}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Excluir Mundo?</DialogTitle>
						<DialogDescription>
							Isso removerá a ambientação do Mundo. As campanhas pertencentes a
							ele continuarão acessíveis no seu Mundo Padrão. Esta ação não pode
							ser desfeita.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="ghost" onClick={() => setWorldToDelete(null)}>
							Cancelar
						</Button>
						<Button
							onClick={handleDeleteWorld}
							variant="destructive"
							loading={isDeletingWorld}
							loadingText="Excluindo..."
						>
							Excluir Mundo
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	);
}

function useIsMobileSidebar() {
	const [isMobile, setIsMobile] = useState(() =>
		typeof window === "undefined"
			? false
			: window.matchMedia("(max-width: 767px)").matches,
	);

	useEffect(() => {
		const mediaQuery = window.matchMedia("(max-width: 767px)");
		const updateIsMobile = () => setIsMobile(mediaQuery.matches);
		updateIsMobile();
		mediaQuery.addEventListener("change", updateIsMobile);
		return () => mediaQuery.removeEventListener("change", updateIsMobile);
	}, []);

	return isMobile;
}
