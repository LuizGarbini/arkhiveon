import {
	Circle,
	Eraser,
	Hexagon,
	Square,
	Trash2,
	Triangle,
	Zap,
} from "lucide-react";
import type { ComponentType } from "react";
import { useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	segmentClass,
	VTTOptionsBar,
	VTTOptionsDivider,
	VTTSegmented,
} from "@/components/vtt/vtt-options-bar";
import { useAuth } from "@/lib/auth";
import { useRPGStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { rollOnTable } from "@/lib/vtt/feed-sync";
import { rollStopped } from "@/lib/vtt/roll-reveal";
import { useRollStore } from "@/lib/vtt/roll-store";
import { formatDistance } from "@/lib/vtt/ruler-path";
import {
	type AimDamage,
	clearSpellAim,
	spellRollLabel,
	templateOfSpell,
	useSpellFollow,
} from "@/lib/vtt/spell-follow";
import { stage } from "@/lib/vtt/stage";
import {
	listedSpellTemplates,
	spellTemplateOwnerName,
	spellTemplateTitle,
	type VTTSpellTemplate,
	type VTTTemplateKind,
} from "@/lib/vtt/template-math";
import {
	canRemoveSpellTemplate,
	templateIdsToClear,
} from "@/lib/vtt/template-permissions";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { useTemplateTargets } from "./use-template-targets";
import { VTTTemplateSaveForm } from "./vtt-template-save-form";

const KINDS: {
	id: VTTTemplateKind;
	label: string;
	hint: string;
	icon: ComponentType<{ className?: string }>;
	iconClass?: string;
}[] = [
	{
		id: "cone15",
		label: "Cone 15°",
		hint: "Sopro estreito",
		icon: Triangle,
		iconClass: "scale-x-50",
	},
	{ id: "cone60", label: "Cone 60°", hint: "Cone clássico", icon: Triangle },
	{ id: "sphere", label: "Esfera", hint: "Raio esférico", icon: Circle },
	{
		id: "line",
		label: "Linha",
		hint: "Relâmpago, 1 casa de largura",
		icon: Zap,
	},
	{ id: "cube", label: "Cubo", hint: "Área quadrada", icon: Square },
];

/** Alcances comuns em casas (1,5 m: 3 · 4,5 · 6 · 9 · 18 m). */
const SIZE_CELLS = [2, 3, 4, 6, 12];

/** Quem lançou rola o dano ali mesmo, com a área marcada. */
function AimDamageButton({
	name,
	damage,
	onDone,
}: {
	name: string;
	damage: AimDamage;
	/** Área marcada e dano rolado: não falta nada, a mira se fecha. */
	onDone: () => void;
}) {
	const [state, setState] = useState<"idle" | "rolling" | "failed">("idle");
	const campaignId = useRPGStore((s) => s.activeCampaignId);
	const sceneId = useVTTStore((s) => s.activeSceneId);
	const ready = useRollStore((s) => s.status === "ready");
	if (!campaignId || !sceneId || !ready) return null;
	async function roll() {
		setState("rolling");
		const rolled = await rollOnTable({
			campaignId: campaignId as string,
			sceneId: sceneId as string,
			formula: damage.formula,
			secret: false,
			characterId: damage.characterId,
			label: spellRollLabel(name, "Dano"),
		}).catch(() => ({ ok: false as const }));
		if (rolled.ok) await rollStopped(rolled.rollId);
		if (rolled.ok) onDone();
		else setState("failed");
	}
	return (
		<Button
			type="button"
			size="touch"
			className="order-last w-full px-3 tabular-nums sm:order-none sm:w-auto"
			disabled={state === "rolling"}
			onClick={() => void roll()}
		>
			{state === "rolling"
				? "Rolando…"
				: state === "failed"
					? "Tentar de novo"
					: `Rolar dano ${damage.formula}`}
		</Button>
	);
}

/** Só o que falta para marcar a área de uma magia lançada, sem cobrir a luta. */
function SpellAimBar({
	aim,
	placed,
	onClose,
}: {
	aim: { name: string; size: string; damage?: AimDamage };
	placed: boolean;
	onClose: () => void;
}) {
	return (
		<section
			aria-label={`Marcar a área de ${aim.name}`}
			data-vtt-spell-aim=""
			{...stage("tool")}
			className="absolute z-20 flex w-fit flex-wrap items-center gap-1 rounded-2xl border border-primary/55 bg-card/95 p-1 pl-3 shadow-lg backdrop-blur-md select-none sm:max-w-lg motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150"
		>
			<Hexagon aria-hidden="true" className="size-4 shrink-0 text-primary" />
			<span className="min-w-0 flex-1 px-1.5" aria-live="polite">
				<span className="block truncate text-sm leading-5 font-semibold text-foreground">
					{placed ? "Área marcada" : "Toque no mapa"}
				</span>
				<span className="block truncate text-xs leading-4 text-muted-foreground tabular-nums">
					<span className="max-sm:hidden">{aim.name} · </span>
					{aim.size}
				</span>
			</span>
			<Button
				type="button"
				size="touch"
				variant="ghost"
				className="shrink-0 px-2.5"
				onClick={clearSpellAim}
			>
				Ajustar
			</Button>
			{placed && aim.damage && (
				<AimDamageButton name={aim.name} damage={aim.damage} onDone={onClose} />
			)}
			<Button
				type="button"
				size="touch"
				data-vtt-back=""
				variant={placed && !aim.damage ? "default" : "secondary"}
				className="shrink-0 px-3"
				onClick={onClose}
			>
				{placed ? "Pronto" : "Cancelar"}
			</Button>
		</section>
	);
}

export function VTTTemplateControls({
	onClearTemplates,
	onRemoveTemplates,
	onFocusPoint,
	onRefreshSaveRequests,
}: {
	onClearTemplates: (ids: string[]) => void;
	onRemoveTemplates?: (ids: string[]) => void;
	onFocusPoint?: (x: number, y: number) => void;
	onRefreshSaveRequests?: () => Promise<void>;
}) {
	const { user } = useAuth();
	const spellNameId = useId();
	const activeTool = useVTTStore((s) => s.activeTool);
	const showTemplateControls = useVTTStore((s) => s.showTemplateControls);
	const setShowTemplateControls = useVTTStore((s) => s.setShowTemplateControls);
	const setActiveTool = useVTTStore((s) => s.setActiveTool);
	const activeTemplateKind = useVTTStore((s) => s.activeTemplateKind);
	const setActiveTemplateKind = useVTTStore((s) => s.setActiveTemplateKind);
	const templateSizeCells = useVTTStore((s) => s.templateSizeCells);
	const setTemplateSizeCells = useVTTStore((s) => s.setTemplateSizeCells);
	const templateSpellName = useVTTStore((s) => s.templateSpellName);
	const setTemplateSpellName = useVTTStore((s) => s.setTemplateSpellName);
	const clearPlacedTemplates = useVTTStore((s) => s.clearPlacedTemplates);
	const removeTemplatesByIds = useVTTStore((s) => s.removeTemplatesByIds);
	const placedTemplates = useVTTStore((s) => s.placedTemplates);
	const remoteTemplates = useVTTStore((s) => s.remoteTemplates);
	const selectedTemplateId = useVTTStore((s) => s.selectedTemplateId);
	const setSelectedTemplateId = useVTTStore((s) => s.setSelectedTemplateId);
	const isGM = useVTTStore((s) => s.isGM);
	const isCoGM = useVTTStore((s) => s.isCoGM);
	const scenes = useVTTStore((s) => s.scenes);
	const activeSceneId = useVTTStore((s) => s.activeSceneId);
	const scene = scenes.find((s) => s.id === activeSceneId);
	const listed = useMemo(
		() => listedSpellTemplates(placedTemplates, remoteTemplates),
		[placedTemplates, remoteTemplates],
	);
	const placedIds = useMemo(
		() => new Set(placedTemplates.map((template) => template.id)),
		[placedTemplates],
	);
	const clearIds = useMemo(
		() =>
			templateIdsToClear(
				{ isGM, isCoGM },
				placedTemplates,
				Object.keys(remoteTemplates),
			),
		[isGM, isCoGM, placedTemplates, remoteTemplates],
	);

	const selectedTemplate =
		isGM && showTemplateControls
			? listed.find(({ id }) => id === selectedTemplateId)
			: undefined;
	const {
		tokens: areaTokens,
		points,
		terrain,
		footprint,
	} = useTemplateTargets(selectedTemplate);
	const aim = useSpellFollow((state) => state.aim);

	if (!showTemplateControls) return null;

	const scale = scene?.gridScaleDistance ?? 1.5;
	const unit = scene?.gridScaleUnit ?? "m";
	const actor = { userId: user?.id, isGM, isCoGM };
	const handleClose = () => {
		setShowTemplateControls(false);
		if (activeTool === "template") setActiveTool("select");
	};
	const removeOne = (template: VTTSpellTemplate) => {
		if (
			!canRemoveSpellTemplate(actor, template, {
				unownedBelongsTo: placedIds.has(template.id) ? actor.userId : null,
			})
		)
			return;
		onRemoveTemplates?.([template.id]);
		removeTemplatesByIds([template.id]);
	};

	if (aim && activeTool === "template" && aim.name === templateSpellName)
		return (
			<SpellAimBar
				// Cada magia começa do zero, mesmo com outra ainda rolando o dano.
				key={aim.olderTemplates.join()}
				aim={aim}
				placed={Boolean(templateOfSpell(aim.name, aim.olderTemplates, listed))}
				onClose={() => {
					// O dano leva segundos: se outra magia já está na mira, ela fica.
					if (useSpellFollow.getState().aim !== aim) return;
					clearSpellAim();
					handleClose();
				}}
			/>
		);

	return (
		<VTTOptionsBar
			label="Moldes"
			icon={Hexagon}
			closeLabel="Fechar moldes de magia"
			onClose={handleClose}
			footer={
				<div className="pointer-events-auto flex max-h-[max(8rem,calc(100dvh-16rem))] w-full min-w-0 max-w-xl flex-col gap-1.5 overflow-y-auto overscroll-contain sm:w-[32rem] [&>*]:shrink-0">
					<form
						className="pointer-events-auto flex min-w-0 items-center gap-1 rounded-2xl border border-border/70 bg-card/95 p-1 shadow-xl backdrop-blur-md"
						onSubmit={(event) => {
							event.preventDefault();
							setActiveTool("template");
						}}
					>
						<label
							htmlFor={spellNameId}
							className="shrink-0 cursor-text px-2.5 text-xs font-medium text-muted-foreground"
						>
							Magia
						</label>
						<input
							id={spellNameId}
							type="text"
							value={templateSpellName}
							onChange={(event) => setTemplateSpellName(event.target.value)}
							placeholder="Nome da magia"
							spellCheck={false}
							autoComplete="off"
							aria-label="Nome da magia"
							className="h-[44px] min-w-0 flex-1 bg-transparent text-[16px] text-foreground outline-none placeholder:text-muted-foreground md:text-sm"
						/>
					</form>
					<div className="pointer-events-auto flex min-w-0 items-center gap-1 rounded-2xl border border-border/70 bg-card/95 p-1 shadow-xl backdrop-blur-md">
						<div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
							<span className="shrink-0 px-2.5 text-xs font-medium text-muted-foreground">
								Alcance
							</span>
							<VTTSegmented legend="Alcance do molde">
								<button
									type="button"
									aria-pressed={templateSizeCells === null}
									title="O arrasto define o alcance"
									onClick={() => setTemplateSizeCells(null)}
									className={segmentClass(templateSizeCells === null)}
								>
									Arrastar
								</button>
								{SIZE_CELLS.map((cells) => (
									<button
										type="button"
										key={cells}
										aria-pressed={templateSizeCells === cells}
										onClick={() => {
											setTemplateSizeCells(cells);
											setActiveTool("template");
										}}
										className={cn(
											segmentClass(templateSizeCells === cells),
											"tabular-nums",
										)}
									>
										{formatDistance(cells * scale, unit)}
									</button>
								))}
							</VTTSegmented>
						</div>
						<VTTOptionsDivider />
						<button
							type="button"
							aria-label={`Limpar moldes (${clearIds.length})`}
							onClick={() => {
								onClearTemplates(clearIds);
								if (isGM || isCoGM) removeTemplatesByIds(clearIds);
								else clearPlacedTemplates();
							}}
							disabled={clearIds.length === 0}
							className="ml-auto inline-flex h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-muted-foreground transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 [@media(hover:hover)]:hover:bg-accent [@media(hover:hover)]:hover:text-foreground"
						>
							<Eraser className="size-4" />
							Limpar
							<span className="tabular-nums">({clearIds.length})</span>
						</button>
					</div>
					{listed.length > 0 ? (
						<ul
							aria-label="Moldes na mesa"
							className="pointer-events-auto flex max-h-28 sm:max-h-48 w-full min-w-0 flex-col gap-1 overflow-y-auto rounded-2xl border border-border/70 bg-card/95 p-1 shadow-xl backdrop-blur-md"
						>
							{listed.map((template) => {
								const title = spellTemplateTitle(template);
								const owner = spellTemplateOwnerName(template, user?.id);
								const allowed = canRemoveSpellTemplate(actor, template, {
									unownedBelongsTo: placedIds.has(template.id)
										? actor.userId
										: null,
								});
								const selected = selectedTemplateId === template.id;
								return (
									<li
										key={template.id}
										className="flex min-w-0 items-center gap-1"
									>
										<button
											type="button"
											aria-pressed={selected}
											onClick={() => setSelectedTemplateId(template.id)}
											className={cn(
												"flex min-h-[44px] min-w-0 flex-1 flex-col items-start justify-center rounded-xl px-2.5 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.99]",
												selected
													? "bg-primary/15 text-foreground"
													: "text-foreground [@media(hover:hover)]:hover:bg-accent",
											)}
										>
											<span className="w-full truncate text-sm font-medium">
												{title}
											</span>
											<span className="w-full truncate text-xs text-muted-foreground">
												{owner}
											</span>
										</button>
										<Button
											type="button"
											variant="ghost"
											size="icon-touch"
											aria-label={`Excluir ${title} de ${owner}`}
											title={
												allowed
													? `Excluir ${title}`
													: "Só quem colocou, o mestre ou o co-mestre pode excluir"
											}
											disabled={!allowed}
											onClick={() => removeOne(template)}
											className={cn("shrink-0", allowed && "text-destructive")}
										>
											<Trash2 />
										</Button>
									</li>
								);
							})}
						</ul>
					) : null}
					{selectedTemplate && (
						<section
							aria-label="Miniaturas no molde"
							className="pointer-events-auto min-w-0 rounded-2xl border border-border/70 bg-card/95 p-2 shadow-xl backdrop-blur-md"
						>
							<p className="px-1 text-xs font-medium text-muted-foreground">
								{selectedTemplate.respectWalls && !terrain
									? "Aguardando a confirmação das paredes."
									: selectedTemplate.respectWalls && !points.length
										? "A origem está sobre uma parede."
										: areaTokens.length === 0
											? "Nenhuma miniatura na área"
											: `${areaTokens.length} ${areaTokens.length === 1 ? "miniatura" : "miniaturas"} na área do mapa`}
							</p>
							{selectedTemplate.respectWalls && points.length > 0 && (
								<p className="px-1 text-xs text-muted-foreground">
									Paredes, portas e janelas fechadas bloqueiam a magia.
								</p>
							)}
							{areaTokens.length > 0 && (
								<ul className="mt-1 flex max-h-24 flex-wrap gap-1 overflow-y-auto">
									{areaTokens.map((token) => (
										<li key={token.id} className="min-w-0 max-w-full">
											{onFocusPoint ? (
												<Button
													type="button"
													size="touch"
													variant="ghost"
													className="max-w-full px-2 text-xs"
													onClick={() => onFocusPoint(token.x, token.y)}
												>
													<span className="truncate">{token.name}</span>
												</Button>
											) : (
												<span className="block truncate p-2 text-xs">
													{token.name}
												</span>
											)}
										</li>
									))}
								</ul>
							)}
							{points.length > 64 && areaTokens.length > 0 && (
								<p className="px-1 text-xs text-muted-foreground">
									O contorno é complexo demais para a onda de impacto. O teste
									mantém os alvos listados.
								</p>
							)}
							{activeSceneId && scene?.isActive && onRefreshSaveRequests && (
								<VTTTemplateSaveForm
									key={selectedTemplate.id}
									sceneId={activeSceneId}
									title={spellTemplateTitle(selectedTemplate)}
									tokens={areaTokens}
									footprint={footprint}
									onRefresh={onRefreshSaveRequests}
								/>
							)}
						</section>
					)}
				</div>
			}
		>
			<VTTSegmented legend="Forma do molde">
				{KINDS.map((kind) => {
					const Icon = kind.icon;
					const isActive = activeTemplateKind === kind.id;
					return (
						<button
							type="button"
							key={kind.id}
							title={kind.hint}
							aria-pressed={isActive}
							onClick={() => {
								setActiveTemplateKind(kind.id);
								setActiveTool("template");
							}}
							className={segmentClass(isActive)}
						>
							<Icon
								className={cn(
									"size-4",
									isActive ? "text-primary" : "",
									kind.iconClass,
								)}
							/>
							{kind.label}
						</button>
					);
				})}
			</VTTSegmented>
		</VTTOptionsBar>
	);
}
