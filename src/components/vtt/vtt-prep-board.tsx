/**
 * "Preparar": todas as cenas da mesa numa tabela, com o que falta em cada
 * uma. O mestre vê de relance qual cena aguenta ir a jogo e resolve o resto
 * sem abrir cena por cena.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
	LIGHT_LABEL,
	SCENE_STATE_LABEL,
	type SceneCounts,
	type SceneReadinessState,
	sceneChecks,
	sceneReadiness,
} from "@/lib/vtt/scene-readiness";
import type { VTTScene, VTTSceneFolder } from "@/lib/vtt/types";

export type PrepCounts =
	| { status: "loading" }
	| { status: "error" }
	| {
			status: "ready";
			walls: ReadonlyMap<string, number>;
			tokens: ReadonlyMap<string, number>;
	  };

const stateClass: Record<SceneReadinessState, string> = {
	live: "text-primary",
	ready: "text-emerald-400",
	almost: "text-amber-300",
	draft: "text-muted-foreground",
};

function Stat({
	label,
	value,
	tone,
}: {
	label: string;
	value: string;
	tone?: string;
}) {
	return (
		<div className="flex min-w-0 flex-1 flex-col gap-0.5 px-4 not-first:border-l not-first:border-border max-sm:px-3">
			<dt className="text-[11px] font-medium text-muted-foreground">{label}</dt>
			<dd
				className={cn(
					"truncate text-[17px] font-semibold tabular-nums text-foreground",
					tone,
				)}
			>
				{value}
			</dd>
		</div>
	);
}

export function VTTPrepBoard({
	open,
	scenes,
	folders,
	counts,
	onClose,
	onOpenScene,
	onPlayScene,
	onNewScene,
}: {
	open: boolean;
	scenes: readonly VTTScene[];
	folders: readonly VTTSceneFolder[];
	counts: PrepCounts;
	onClose: () => void;
	onOpenScene: (sceneId: string) => void;
	onPlayScene: (sceneId: string) => Promise<void>;
	onNewScene: () => void;
}) {
	const [folder, setFolder] = useState<string | null>(null);
	const [picked, setPicked] = useState<string | null>(null);
	const [playing, setPlaying] = useState(false);

	const countsOf = (sceneId: string): SceneCounts =>
		counts.status === "ready"
			? {
					walls: counts.walls.get(sceneId) ?? 0,
					tokens: counts.tokens.get(sceneId) ?? 0,
				}
			: { walls: 0, tokens: 0 };
	const known = counts.status === "ready";
	const rows = scenes.map((scene) => ({
		scene,
		counts: countsOf(scene.id),
		state: sceneReadiness(scene, countsOf(scene.id)),
	}));
	const order: SceneReadinessState[] = ["live", "almost", "draft", "ready"];
	const visible = rows
		.filter((row) => folder === null || row.scene.folderId === folder)
		.sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
	const selected =
		rows.find((row) => row.scene.id === picked) ??
		visible.find((row) => row.state === "almost" || row.state === "draft") ??
		visible[0] ??
		null;
	const live = rows.find((row) => row.state === "live");
	const usedFolders = folders.filter((item) =>
		scenes.some((scene) => scene.folderId === item.id),
	);
	const amount = (state: SceneReadinessState) =>
		known ? String(rows.filter((row) => row.state === state).length) : "…";

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next && !playing) onClose();
			}}
		>
			<DialogContent
				closeButtonSize="icon-touch"
				className="vtt-dialog flex h-[min(92dvh,50rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl max-sm:h-[100dvh] max-sm:max-w-full max-sm:rounded-none"
			>
				<header className="flex shrink-0 flex-col gap-1 border-b border-border px-5 pt-5 pb-4 pr-16 sm:px-7">
					<DialogTitle className="text-xl font-semibold text-foreground">
						Preparar as cenas
					</DialogTitle>
					<DialogDescription className="text-sm text-muted-foreground">
						Veja o que falta em cada cena antes de levar o grupo para lá.
					</DialogDescription>
				</header>

				<div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-5 sm:p-7 md:overflow-hidden">
					<dl className="flex shrink-0 rounded-xl border border-border bg-card py-3">
						<Stat label="Cenas" value={String(scenes.length)} />
						<Stat
							label="Prontas"
							value={amount("ready")}
							tone="text-emerald-400"
						/>
						<Stat
							label="Faltando algo"
							value={
								known
									? String(
											rows.filter(
												(row) =>
													row.state === "almost" || row.state === "draft",
											).length,
										)
									: "…"
							}
							tone="text-amber-300"
						/>
						<Stat
							label="Em jogo agora"
							value={live?.scene.name ?? "Nenhuma"}
							tone={live ? "text-primary" : "text-muted-foreground"}
						/>
					</dl>

					<div className="flex min-h-0 flex-1 flex-col gap-4 md:flex-row">
						<div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
							{usedFolders.length > 0 && (
								<div
									role="tablist"
									aria-label="Pastas"
									className="flex shrink-0 gap-5 overflow-x-auto border-b border-border"
								>
									{[{ id: null, name: "Todas" }, ...usedFolders].map((item) => (
										<button
											key={item.id ?? "all"}
											type="button"
											role="tab"
											aria-selected={folder === item.id}
											onClick={() => setFolder(item.id)}
											className={cn(
												"-mb-px flex min-h-11 shrink-0 items-end border-b-2 pb-2 text-sm whitespace-nowrap transition-colors duration-150",
												folder === item.id
													? "border-primary font-semibold text-foreground"
													: "border-transparent font-medium text-muted-foreground [@media(hover:hover)]:hover:text-foreground",
											)}
										>
											{item.name}
										</button>
									))}
								</div>
							)}
							{counts.status === "error" && (
								<p role="alert" className="text-sm text-destructive">
									Não deu para contar paredes e peças agora. O resto da tabela
									está certo.
								</p>
							)}
							<div className="min-h-0 overflow-auto rounded-xl border border-border bg-card md:flex-1">
								<table className="w-full min-w-[34rem] border-collapse text-sm">
									<thead>
										<tr className="text-left text-[11px] tracking-wide text-muted-foreground uppercase">
											<th scope="col" className="h-10 px-4 font-semibold">
												Cena
											</th>
											{["Mapa", "Paredes", "Peças", "Luz", "Estado"].map(
												(head) => (
													<th
														key={head}
														scope="col"
														className="h-10 px-4 text-right font-semibold"
													>
														{head}
													</th>
												),
											)}
										</tr>
									</thead>
									<tbody>
										{visible.length === 0 && (
											<tr className="border-t border-border">
												<td
													colSpan={6}
													className="h-24 px-4 text-center text-muted-foreground"
												>
													Ainda não há cenas aqui. Crie a primeira em "Nova
													cena".
												</td>
											</tr>
										)}
										{visible.map((row) => {
											const on = selected?.scene.id === row.scene.id;
											return (
												<tr
													key={row.scene.id}
													aria-selected={on}
													className={cn(
														"border-t border-border",
														on && "bg-muted",
													)}
												>
													<th scope="row" className="p-0 text-left">
														<button
															type="button"
															onClick={() => setPicked(row.scene.id)}
															className="flex min-h-[52px] w-full items-center px-4 text-left font-semibold text-foreground [@media(hover:hover)]:hover:text-primary"
														>
															{row.scene.name}
														</button>
													</th>
													<td
														className={cn(
															"px-4 text-right",
															row.scene.mapImageUrl
																? "text-muted-foreground"
																: "text-amber-300",
														)}
													>
														{row.scene.mapImageUrl ? "Pronto" : "Sem mapa"}
													</td>
													<td className="px-4 text-right text-muted-foreground tabular-nums">
														{known ? row.counts.walls : "…"}
													</td>
													<td
														className={cn(
															"px-4 text-right tabular-nums",
															known && row.counts.tokens === 0
																? "text-amber-300"
																: "text-muted-foreground",
														)}
													>
														{known ? row.counts.tokens : "…"}
													</td>
													<td className="px-4 text-right whitespace-nowrap text-muted-foreground">
														{LIGHT_LABEL[row.scene.lightLevel ?? "bright"]}
													</td>
													<td
														className={cn(
															"px-4 text-right font-medium whitespace-nowrap",
															stateClass[row.state],
														)}
													>
														{known || row.state === "live"
															? SCENE_STATE_LABEL[row.state]
															: "…"}
													</td>
												</tr>
											);
										})}
									</tbody>
								</table>
							</div>
						</div>

						{selected && (
							<section
								aria-label={`Cena ${selected.scene.name}`}
								className="flex shrink-0 flex-col gap-3 rounded-xl border border-border bg-card p-4 md:w-[21rem] md:overflow-y-auto"
							>
								{selected.scene.mapImageUrl ? (
									<img
										src={selected.scene.mapImageUrl}
										alt=""
										className="aspect-[3/1] w-full rounded-lg object-cover"
									/>
								) : (
									<div className="flex aspect-[3/1] w-full items-center justify-center rounded-lg bg-muted text-sm text-muted-foreground">
										Sem mapa
									</div>
								)}
								<div>
									<h3 className="text-[17px] font-semibold text-foreground">
										{selected.scene.name}
									</h3>
									<p className="text-xs text-muted-foreground">
										{known || selected.state === "live"
											? SCENE_STATE_LABEL[selected.state]
											: "Conferindo…"}
									</p>
								</div>
								<div>
									<p className="pb-1 text-[11px] font-medium text-muted-foreground">
										O que falta para jogar
									</p>
									<ul>
										{sceneChecks(selected.scene, selected.counts).map(
											(check) => (
												<li
													key={check.id}
													className="flex min-h-10 items-center gap-3 border-b border-border text-sm"
												>
													<span
														aria-hidden
														className={cn(
															"size-[18px] shrink-0 rounded-full border-[1.5px]",
															check.done
																? "border-emerald-400 bg-emerald-400"
																: check.required
																	? "border-amber-300"
																	: "border-input",
														)}
													/>
													<span
														className={cn(
															"min-w-0 flex-1",
															check.done
																? "text-muted-foreground"
																: "text-foreground",
														)}
													>
														{check.label}
													</span>
													<span className="text-xs text-muted-foreground">
														{check.done
															? "Feito"
															: check.required
																? "Falta"
																: "Opcional"}
													</span>
												</li>
											),
										)}
									</ul>
								</div>
								<div className="mt-auto flex flex-wrap gap-2 pt-1">
									<Button
										type="button"
										variant="outline"
										className="h-11 flex-1 rounded-xl"
										disabled={playing}
										onClick={() => onOpenScene(selected.scene.id)}
									>
										Abrir para preparar
									</Button>
									<Button
										type="button"
										className="h-11 flex-1 rounded-xl"
										disabled={playing || selected.state === "live"}
										onClick={async () => {
											setPlaying(true);
											try {
												await onPlayScene(selected.scene.id);
											} finally {
												setPlaying(false);
											}
										}}
									>
										{selected.state === "live"
											? "Em jogo"
											: playing
												? "Exibindo…"
												: "Jogar esta cena"}
									</Button>
								</div>
							</section>
						)}
					</div>
				</div>

				<footer className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-5 py-3 sm:px-7">
					<Button
						type="button"
						variant="ghost"
						className="h-11 rounded-xl"
						onClick={onClose}
					>
						Fechar
					</Button>
					<Button
						type="button"
						variant="outline"
						className="h-11 rounded-xl"
						onClick={onNewScene}
					>
						Nova cena
					</Button>
				</footer>
			</DialogContent>
		</Dialog>
	);
}
