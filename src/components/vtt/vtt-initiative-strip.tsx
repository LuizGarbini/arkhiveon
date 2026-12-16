import {
	ChevronLeft,
	ChevronRight,
	EyeOff,
	StepBack,
	StepForward,
} from "lucide-react";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { StudioToken } from "@/components/vtt-v2/studio-table-model";
import { cn } from "@/lib/utils";
import {
	type Combatant,
	nextTurn,
	previousTurn,
	visibleCombatants,
} from "@/lib/vtt/combat";
import { useCombatStore } from "@/lib/vtt/combat-store";
import { defeatedCombatant } from "@/lib/vtt/fallen";
import { stage } from "@/lib/vtt/stage";
import { tokenInitials } from "@/lib/vtt/token-initials";
import { useCompactTable } from "./use-compact-table";
import { VTTFollowTurnsButton } from "./vtt-follow-turns-button";
import { FigurePreview } from "./vtt-token-figure-select";

function TurnPortrait({
	token,
	initiative,
	current,
	selected,
	disabled,
	onSelect,
}: {
	token: StudioToken;
	initiative: number | null;
	current: boolean;
	selected: boolean;
	disabled: boolean;
	onSelect: (id: string) => void;
}) {
	const photo = token.identityPortrait ?? token.portrait;
	const fallen = token.vitals?.current === 0;
	const label = `${token.name}${initiative !== null ? `, iniciativa ${initiative}` : ""}${fallen ? ", com 0 PV" : ""}${token.viewerHidden ? ", oculto para jogadores" : ""}`;
	return (
		<li
			className="flex w-[52px] shrink-0 snap-start justify-center"
			aria-current={current ? "step" : undefined}
		>
			<Button
				type="button"
				size="icon-touch"
				variant="ghost"
				className="relative rounded-full disabled:opacity-100 data-disabled:opacity-100"
				aria-label={`Enquadrar ${label}`}
				aria-pressed={disabled ? undefined : selected}
				title={label}
				disabled={disabled}
				onKeyDown={(event) => {
					if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
					const row = event.currentTarget.parentElement;
					const sibling =
						event.key === "ArrowRight"
							? row?.nextElementSibling
							: row?.previousElementSibling;
					event.preventDefault();
					event.stopPropagation();
					sibling?.querySelector("button")?.focus();
				}}
				onClick={() => onSelect(token.id)}
			>
				<Avatar
					key={photo}
					aria-hidden="true"
					className={cn(
						"size-[40px] bg-card-elevated ring-1 ring-border transition-shadow duration-150 group-hover/button:ring-primary",
						current && "ring-2 ring-amber-300",
						fallen && "opacity-40 grayscale",
						selected && "outline-2 outline-offset-3 outline-primary",
					)}
				>
					{photo && <AvatarImage src={photo} alt="" />}
					<AvatarFallback className="overflow-hidden bg-muted text-xs text-foreground">
						{token.figure ? (
							<FigurePreview compact figure={token.figure} />
						) : (
							tokenInitials(token.name)
						)}
					</AvatarFallback>
				</Avatar>
				<span
					aria-hidden="true"
					className={cn(
						"absolute -right-1 -bottom-0.5 min-w-5 rounded-md px-1 text-xs font-bold leading-5 tabular-nums ring-1 ring-background",
						current
							? "bg-amber-300 text-amber-950"
							: "bg-background text-foreground",
					)}
				>
					{initiative ?? "–"}
				</span>
				{token.viewerHidden && (
					<span
						aria-hidden="true"
						className="absolute -top-0.5 -left-0.5 rounded-full bg-background p-0.5 text-muted-foreground"
					>
						<EyeOff className="size-3.5" />
					</span>
				)}
			</Button>
		</li>
	);
}

// Rola somente a fila. Uma atualização remota nunca deve mover o foco do jogador.
function revealTurn(list: HTMLOListElement | null) {
	const viewport = list?.parentElement;
	const active = list?.querySelector<HTMLElement>('[aria-current="step"]');
	if (!viewport || !active) return;
	const bounds = viewport.getBoundingClientRect();
	const item = active.getBoundingClientRect();
	if (item.left >= bounds.left - 1 && item.right <= bounds.right + 1) return;
	viewport.scrollBy?.({
		left: item.left - bounds.left + (item.width - bounds.width) / 2,
	});
}

function TurnQueue({
	activeIndex,
	count,
	children,
	list,
}: {
	list: React.RefObject<HTMLOListElement | null>;
	activeIndex: number;
	count: number;
	children: React.ReactNode;
}) {
	const box = useRef<HTMLDivElement>(null);
	const [edges, setEdges] = useState({
		overflow: false,
		left: false,
		right: false,
	});
	const measure = useCallback(() => {
		const track = list.current;
		const viewport = track?.parentElement;
		if (!track || !box.current || !viewport) return;
		const overflow = track.offsetWidth > box.current.clientWidth;
		const left = viewport.scrollLeft > 1;
		const right =
			viewport.scrollLeft + viewport.clientWidth < viewport.scrollWidth - 1;
		setEdges((prev) =>
			prev.overflow === overflow && prev.left === left && prev.right === right
				? prev
				: { overflow, left, right },
		);
	}, [list]);
	useLayoutEffect(() => {
		const track = list.current;
		const viewport = track?.parentElement;
		const outer = box.current;
		if (!track || !viewport || !outer || typeof ResizeObserver === "undefined")
			return;
		const observer = new ResizeObserver(() => {
			measure();
			revealTurn(track);
		});
		observer.observe(outer);
		observer.observe(track);
		observer.observe(viewport);
		return () => observer.disconnect();
	}, [list, measure]);
	useLayoutEffect(() => {
		if (activeIndex >= 0 && activeIndex < count) revealTurn(list.current);
	}, [activeIndex, count, list]);
	function page(direction: number) {
		const viewport = list.current?.parentElement;
		if (viewport)
			viewport.scrollBy({
				left: direction * Math.max(52, viewport.clientWidth - 52),
			});
	}
	return (
		<div
			ref={box}
			data-vtt-turn-queue=""
			className={cn(
				"order-last grid min-w-0 max-w-full items-center justify-items-center max-lg:w-full lg:order-none",
				edges.overflow && "grid-cols-[44px_minmax(0,1fr)_44px]",
			)}
		>
			{edges.overflow && (
				<Button
					size="icon-touch"
					variant="ghost"
					aria-label="Ver combatentes anteriores"
					disabled={!edges.left}
					onClick={() => page(-1)}
				>
					<ChevronLeft />
				</Button>
			)}
			<div
				className="min-w-0 max-w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain scroll-smooth motion-reduce:scroll-auto [scrollbar-width:none]"
				style={{ maxWidth: "round(down, 100%, 52px)" }}
				onScroll={measure}
			>
				<ol
					ref={list}
					aria-label="Ordem de iniciativa"
					className="flex w-max py-1.5"
				>
					{children}
				</ol>
			</div>
			{edges.overflow && (
				<Button
					size="icon-touch"
					variant="ghost"
					aria-label="Ver próximos combatentes"
					disabled={!edges.right}
					onClick={() => page(1)}
				>
					<ChevronRight />
				</Button>
			)}
		</div>
	);
}

export function MasterTurnControls({
	round,
	tokenId,
	combatants,
	byId,
}: {
	round: number;
	tokenId: string | null;
	combatants: readonly Combatant[];
	byId: ReadonlyMap<string, { name: string }>;
}) {
	const phone = useCompactTable();
	const busy = useCombatStore((state) => state.busy);
	const skip = useCombatStore((state) => state.skipDefeated)
		? defeatedCombatant
		: undefined;
	const current = {
		round,
		turnId: combatants.find((row) => row.tokenId === tokenId)?.id ?? null,
	};
	const back = previousTurn(current, combatants, skip);
	const forward = nextTurn(current, combatants, skip);
	function nameOf(id: string | null) {
		const row = combatants.find((entry) => entry.id === id);
		return row && byId.get(row.tokenId)?.name;
	}
	const backName = nameOf(back.turnId);
	const nextName = nameOf(forward.turnId);
	const canGoBack =
		!!current.turnId &&
		(back.round !== round || back.turnId !== current.turnId);
	const nextLabel =
		forward.round !== round ? `Rodada ${forward.round}` : "Próximo turno";
	const previousDescription =
		canGoBack && backName
			? `Voltar para ${backName} · Rodada ${back.round}`
			: "Turno anterior";
	const nextDescription = nextName ? `${nextLabel} · ${nextName}` : nextLabel;
	return (
		<div className="flex shrink-0 items-center gap-1">
			<Button
				type="button"
				variant="outline"
				size="icon-touch"
				aria-label="Turno anterior"
				aria-description={previousDescription}
				title={previousDescription}
				disabled={busy || !canGoBack}
				onClick={() => void useCombatStore.getState().previous()}
			>
				<StepBack aria-hidden="true" />
			</Button>
			<Button
				type="button"
				variant="secondary"
				size="touch"
				className={cn(
					"w-[44px] px-0",
					!phone && "sm:w-52 sm:justify-between sm:px-3",
				)}
				disabled={busy || !combatants.length}
				aria-label="Próximo turno"
				aria-description={nextDescription}
				title={nextDescription}
				onClick={() => void useCombatStore.getState().next()}
			>
				<span
					className={cn(
						"hidden min-w-0 flex-1 text-left",
						!phone && "sm:block",
					)}
				>
					<span className="block text-xs font-medium text-muted-foreground tabular-nums">
						{nextLabel}
					</span>
					{nextName && (
						<span className="block truncate text-sm font-semibold">
							{nextName}
						</span>
					)}
				</span>
				<StepForward aria-hidden="true" />
			</Button>
		</div>
	);
}

export function VTTInitiativeStrip({
	round,
	tokenId,
	combatants,
	tokens,
	isGM,
	onSelect,
	onLocate,
	selection = [],
	disableSelection = false,
	playerTurn,
}: {
	round: number;
	tokenId: string | null;
	combatants: readonly Combatant[];
	tokens: readonly StudioToken[];
	isGM: boolean;
	onSelect: (id: string) => void;
	onLocate: (id: string) => void;
	selection?: readonly string[];
	disableSelection?: boolean;
	playerTurn?: { pending: boolean; finish: () => void };
}) {
	const list = useRef<HTMLOListElement>(null);
	const byId = new Map(
		tokens
			.filter((token) => isGM || !token.viewerHidden)
			.map((token) => [token.id, token]),
	);
	const rows = visibleCombatants(combatants, new Set(byId.keys()));
	const activeIndex = rows.findIndex((row) => row.tokenId === tokenId);
	const active = tokenId && activeIndex >= 0 ? byId.get(tokenId) : undefined;
	const title = active ? `Vez de ${active.name}` : "Vez do mestre";
	const heading = (
		<>
			<span className="text-[12px] font-medium leading-[16px] tabular-nums text-muted-foreground">
				<span className={playerTurn ? "max-[382px]:sr-only" : undefined}>
					Rodada {round}
				</span>
				{playerTurn && (
					<span className="font-semibold text-amber-300">
						<span aria-hidden="true" className="max-[382px]:hidden">
							{" "}
							·{" "}
						</span>
						Sua vez
					</span>
				)}
			</span>
			<span className="block max-w-full shrink-0 truncate text-sm font-semibold text-foreground">
				{active ? (
					<>
						<span className="line-clamp-2 whitespace-normal break-words text-left leading-[14px] sm:hidden">
							{active.name}
						</span>
						<span className="max-sm:hidden">{title}</span>
					</>
				) : (
					title
				)}
			</span>
		</>
	);
	return (
		<section
			data-slot="vtt-initiative"
			{...stage("turn")}
			aria-label="Iniciativa no tabuleiro"
			className="absolute z-20 flex min-w-0 max-w-[66rem] flex-wrap items-center gap-x-1 gap-y-0.5 rounded-2xl border border-border/70 bg-card/95 p-1.5 shadow-lg backdrop-blur-md md:max-w-[44rem] lg:w-fit lg:max-w-[min(66rem,calc(100%-12rem))] lg:flex-nowrap lg:gap-x-2"
		>
			<div
				aria-live="polite"
				aria-atomic="true"
				className="min-w-0 flex-1 lg:w-48 lg:flex-none"
			>
				{active && !disableSelection ? (
					<Button
						type="button"
						size="touch"
						variant="ghost"
						className="w-full flex-col items-start gap-0 px-1 sm:px-2"
						aria-label={`${title}. Localizar no mapa`}
						aria-description={`Rodada ${round}${playerTurn ? ", sua vez" : ""}`}
						title={`${title}. Localizar no mapa`}
						onClick={() => {
							revealTurn(list.current);
							onLocate(active.id);
						}}
					>
						{heading}
					</Button>
				) : (
					<div className="flex h-[44px] flex-col items-start justify-center px-2">
						{heading}
					</div>
				)}
			</div>
			{rows.length > 0 && (
				<TurnQueue list={list} activeIndex={activeIndex} count={rows.length}>
					{rows.map((row) => {
						const token = byId.get(row.tokenId);
						return (
							token && (
								<TurnPortrait
									key={row.id}
									token={token}
									current={token.id === tokenId}
									selected={selection.includes(token.id)}
									disabled={disableSelection}
									initiative={row.initiative}
									onSelect={onSelect}
								/>
							)
						);
					})}
				</TurnQueue>
			)}
			{!disableSelection && <VTTFollowTurnsButton compact />}
			{playerTurn && (
				<Button
					type="button"
					size="touch"
					className="max-sm:px-2 max-sm:text-[12px]"
					disabled={playerTurn.pending}
					onClick={playerTurn.finish}
					aria-label={playerTurn.pending ? "Encerrando…" : "Encerrar meu turno"}
				>
					{playerTurn.pending ? "Encerrando…" : "Encerrar turno"}
				</Button>
			)}
			{isGM && !disableSelection && (
				<MasterTurnControls
					round={round}
					tokenId={tokenId}
					combatants={combatants}
					byId={byId}
				/>
			)}
		</section>
	);
}
