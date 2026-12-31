import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, Compass, Plus, Sparkles, XCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { ConfirmDeleteDialog } from "@/components/entity-actions";
import { GroupRecordsNotice } from "@/components/group-records-notice";
import { RpgHero, RpgMap, RpgQuest } from "@/components/icons/rpg-icons";
import { ListLayout } from "@/components/list-layout";
import { PageHeader } from "@/components/page-header";
import { QuestForm } from "@/components/quest-form";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { useActiveCampaignRole, useRPGStore } from "@/lib/store";
import type { Quest } from "@/lib/store/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/quests/")({
	component: QuestsPage,
});

function QuestsPage() {
	const quests = useRPGStore((state) => state.quests);
	const updateQuest = useRPGStore((state) => state.updateQuest);
	const removeQuest = useRPGStore((state) => state.removeQuest);

	const role = useActiveCampaignRole();
	const canManage = role === "owner" || role === "editor";

	const [searchQuery, setSearchQuery] = useState("");
	const [activeFilters, setActiveFilters] = useState<Record<string, string>>(
		{},
	);
	const [isCreateOpen, setIsCreateOpen] = useState(false);
	const [editingQuest, setEditingQuest] = useState<Quest | null>(null);
	const [deletingQuest, setDeletingQuest] = useState<Quest | null>(null);

	const filterGroups = [
		{
			id: "status",
			label: "Status da Missão",
			options: [
				{ label: "Em Andamento", value: "active" },
				{ label: "Concluídas", value: "completed" },
				{ label: "Falhadas", value: "failed" },
			],
		},
		{
			id: "category",
			label: "Tipo de Missão",
			options: [
				{ label: "Principais", value: "main" },
				{ label: "Secundárias", value: "side" },
			],
		},
	];

	const filteredQuests = useMemo(() => {
		return quests.filter((q) => {
			if (
				searchQuery &&
				!q.title.toLowerCase().includes(searchQuery.toLowerCase()) &&
				!q.description?.toLowerCase().includes(searchQuery.toLowerCase()) &&
				!q.giverNpcName?.toLowerCase().includes(searchQuery.toLowerCase()) &&
				!q.locationName?.toLowerCase().includes(searchQuery.toLowerCase())
			) {
				return false;
			}

			if (activeFilters.status && q.status !== activeFilters.status) {
				return false;
			}

			if (activeFilters.category && q.category !== activeFilters.category) {
				return false;
			}

			return true;
		});
	}, [quests, searchQuery, activeFilters]);

	const activeCount = quests.filter((q) => q.status === "active").length;
	const completedCount = quests.filter((q) => q.status === "completed").length;

	return (
		<div className="w-full">
			<PageHeader
				title="Missões"
				description="Acompanhe missões principais, tarefas de facção, recompensas e pistas investigativas do grupo"
				Icon={RpgQuest}
				iconColor="text-muted-foreground"
				eyebrow="Missões da campanha"
				count={quests.length}
				action={
					canManage && (
						<Button onClick={() => setIsCreateOpen(true)} className="gap-2">
							<Plus className="h-4 w-4" /> Nova Missão
						</Button>
					)
				}
			/>

			<div className="px-6 pb-10 sm:px-8">
				<div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
					<ListLayout
						onSearch={setSearchQuery}
						searchPlaceholder="Buscar missões, contratante ou localização..."
						filterGroups={filterGroups}
						activeFilters={activeFilters}
						onFilterChange={(groupId, value) => {
							setActiveFilters((prev) => ({
								...prev,
								[groupId]: prev[groupId] === value ? "" : value,
							}));
						}}
						onClearFilters={() => setActiveFilters({})}
					/>

					<GroupRecordsNotice />

					{/* Resumo de Progresso */}
					<div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
						<div className="rounded-xl border border-border/70 bg-card/60 p-3 flex items-center gap-3">
							<div className="h-9 w-9 shrink-0 rounded-lg bg-foreground/5 text-muted-foreground border border-border flex items-center justify-center">
								<Compass className="h-5 w-5" />
							</div>
							<div className="min-w-0">
								<span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block truncate">
									Em Andamento
								</span>
								<span className="block font-display text-base font-bold leading-tight text-foreground [overflow-wrap:anywhere] sm:truncate sm:text-lg">
									{activeCount} {activeCount === 1 ? "Missão" : "Missões"}
								</span>
							</div>
						</div>

						<div className="rounded-xl border border-border/70 bg-card/60 p-3 flex items-center gap-3">
							<div className="h-9 w-9 shrink-0 rounded-lg bg-foreground/5 text-muted-foreground border border-border flex items-center justify-center">
								<CheckCircle2 className="h-5 w-5" />
							</div>
							<div className="min-w-0">
								<span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block truncate">
									Concluídas
								</span>
								<span className="block font-display text-base font-bold leading-tight text-foreground [overflow-wrap:anywhere] sm:truncate sm:text-lg">
									{completedCount}{" "}
									{completedCount === 1 ? "Cumprida" : "Cumpridas"}
								</span>
							</div>
						</div>

						<div className="col-span-2 sm:col-span-1 rounded-xl border border-border/70 bg-card/60 p-3 flex items-center gap-3">
							<div className="h-9 w-9 shrink-0 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center">
								<RpgQuest className="h-5 w-5" />
							</div>
							<div className="min-w-0">
								<span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block truncate">
									Total de Missões
								</span>
								<span className="block font-display text-base font-bold leading-tight text-foreground [overflow-wrap:anywhere] sm:truncate sm:text-lg">
									{quests.length}{" "}
									{quests.length === 1 ? "Registrada" : "Registradas"}
								</span>
							</div>
						</div>
					</div>

					{filteredQuests.length === 0 ? (
						<EmptyState
							Icon={RpgQuest}
							title="Nenhuma missão encontrada"
							description={
								canManage
									? "Crie ou registre missões para acompanhar os objetivos do grupo."
									: "As missões que o mestre registrar aparecem aqui."
							}
						/>
					) : (
						<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
							{filteredQuests.map((quest) => {
								const isCompleted = quest.status === "completed";
								const isFailed = quest.status === "failed";

								return (
									<div
										key={quest.id}
										className={cn(
											"rounded-2xl border bg-card/70 p-5 shadow-sm space-y-3.5 transition-all flex flex-col justify-between min-w-0 overflow-hidden",
											isCompleted
												? "border-border bg-foreground/5"
												: isFailed
													? "border-rose-500/30 bg-rose-950/10"
													: "border-border/70 hover:border-primary/40",
										)}
									>
										<div className="space-y-2.5 min-w-0">
											<div className="flex items-start justify-between gap-3">
												<div className="space-y-1 min-w-0">
													<div className="flex flex-wrap items-center gap-2">
														<span
															className={cn(
																"px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border",
																quest.category === "main"
																	? "bg-foreground/5 text-muted-foreground border-border"
																	: "bg-muted text-muted-foreground border-border/60",
															)}
														>
															{quest.category === "main"
																? "Principal"
																: "Secundária"}
														</span>

														<span
															className={cn(
																"px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border flex items-center gap-1",
																isCompleted
																	? "bg-foreground/5 text-muted-foreground border-border"
																	: isFailed
																		? "bg-rose-500/15 text-rose-300 border-rose-500/30"
																		: "bg-foreground/5 text-muted-foreground border-border",
															)}
														>
															{isCompleted ? (
																<>
																	<CheckCircle2 className="h-3 w-3" /> Concluída
																</>
															) : isFailed ? (
																<>
																	<XCircle className="h-3 w-3" /> Falhada
																</>
															) : (
																<>
																	<Compass className="h-3 w-3 animate-spin" />{" "}
																	Em Andamento
																</>
															)}
														</span>
													</div>

													<h3 className="font-display font-bold text-base text-foreground leading-snug break-words">
														{quest.title}
													</h3>
												</div>
											</div>

											{quest.description && (
												<p className="text-xs text-muted-foreground leading-relaxed line-clamp-3 break-words">
													{quest.description}
												</p>
											)}

											{/* Metadados: Contratante, Local, Recompensa */}
											<div className="flex flex-wrap items-center gap-y-1.5 gap-x-4 text-xs text-muted-foreground pt-1 border-t border-border/40 min-w-0">
												{quest.giverNpcName && (
													<span className="flex items-center gap-1 min-w-0 truncate">
														<RpgHero className="h-3.5 w-3.5 shrink-0 text-primary" />
														<strong className="text-foreground shrink-0">
															Solicitante:
														</strong>{" "}
														<span className="truncate">
															{quest.giverNpcName}
														</span>
													</span>
												)}

												{quest.locationName && (
													<span className="flex items-center gap-1 min-w-0 truncate">
														<RpgMap className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
														<strong className="text-foreground shrink-0">
															Local:
														</strong>{" "}
														<span className="truncate">
															{quest.locationName}
														</span>
													</span>
												)}

												{quest.reward && (
													<span className="flex items-center gap-1 text-muted-foreground min-w-0 truncate">
														<Sparkles className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
														<strong className="text-foreground shrink-0">
															Recompensa:
														</strong>{" "}
														<span className="truncate">{quest.reward}</span>
													</span>
												)}
											</div>

											{quest.notes && (
												<div className="rounded-xl bg-background/50 p-2.5 border border-border/50 text-xs text-muted-foreground/90 italic break-words">
													"{quest.notes}"
												</div>
											)}
										</div>

										{/* Ações e Alternador de Status */}
										{canManage && (
											<div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/50">
												<div className="flex items-center gap-1">
													<button
														type="button"
														onClick={() =>
															updateQuest(quest.id, {
																status: isCompleted ? "active" : "completed",
															})
														}
														className={cn(
															"min-h-11 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1 border cursor-pointer",
															isCompleted
																? "bg-foreground/5 text-muted-foreground border-border hover:bg-foreground/10"
																: "bg-muted/60 text-muted-foreground border-border hover:bg-foreground/10 hover:text-foreground",
														)}
													>
														<CheckCircle2 className="h-3.5 w-3.5" />
														{isCompleted ? "Concluída" : "Marcar Concluída"}
													</button>
												</div>

												<div className="flex items-center gap-2">
													<Button
														type="button"
														variant="ghost"
														size="sm"
														onClick={() => setEditingQuest(quest)}
														className="h-11 text-xs"
													>
														Editar
													</Button>
													<Button
														type="button"
														variant="ghost"
														size="sm"
														onClick={() => setDeletingQuest(quest)}
														className="h-11 text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-500/10"
													>
														Excluir
													</Button>
												</div>
											</div>
										)}
									</div>
								);
							})}
						</div>
					)}

					<ConfirmDeleteDialog
						open={!!deletingQuest}
						onOpenChange={(open) => {
							if (!open) setDeletingQuest(null);
						}}
						title="Excluir missão?"
						description={`“${deletingQuest?.title ?? ""}” sai do diário de todos. Não dá para desfazer.`}
						confirmLabel="Excluir missão"
						onConfirm={() => {
							if (deletingQuest) removeQuest(deletingQuest.id);
							setDeletingQuest(null);
						}}
					/>

					{/* Modal de Criação */}
					<Dialog
						open={isCreateOpen}
						onOpenChange={setIsCreateOpen}
						keepTypedOnOutsidePress
					>
						<DialogContent className="max-w-xl">
							<DialogHeader>
								<DialogTitle className="font-display flex items-center gap-2">
									<RpgQuest className="h-5 w-5 text-primary" />
									Registrar Nova Missão
								</DialogTitle>
								<DialogDescription>
									Adicione uma tarefa, contrato ou objetivo principal para o
									diário de bordo do grupo.
								</DialogDescription>
							</DialogHeader>
							<QuestForm onClose={() => setIsCreateOpen(false)} />
						</DialogContent>
					</Dialog>

					{/* Modal de Edição */}
					<Dialog
						open={!!editingQuest}
						onOpenChange={(open) => !open && setEditingQuest(null)}
						keepTypedOnOutsidePress
					>
						<DialogContent className="max-w-xl">
							<DialogHeader>
								<DialogTitle className="font-display flex items-center gap-2">
									<RpgQuest className="h-5 w-5 text-primary" />
									Editar Missão
								</DialogTitle>
								<DialogDescription>
									Atualize os detalhes, localização ou status desta missão.
								</DialogDescription>
							</DialogHeader>
							{editingQuest && (
								<QuestForm
									initialQuest={editingQuest}
									onClose={() => setEditingQuest(null)}
								/>
							)}
						</DialogContent>
					</Dialog>
				</div>
			</div>
		</div>
	);
}
