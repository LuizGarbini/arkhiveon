import {
	type ReactNode,
	type RefObject,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { measureAttackDistance } from "@/lib/vtt/attack-range";
import { attackAsked, suggestAttackTarget } from "@/lib/vtt/attack-target";
import { cameraCenteredOn } from "@/lib/vtt/camera-pull";
import { wallBlocksRay } from "@/lib/vtt/line-of-sight";
import type { VTTCharacterOwner } from "@/lib/vtt/permissions";
import { stage } from "@/lib/vtt/stage";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import { clampPlanZoom } from "@/lib/vtt/viewport";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import type { VTTWall } from "@/lib/vtt/walls";
import { mobileAttackViewport } from "./vtt-attack-viewport";
import { VTTBoardAttacks } from "./vtt-board-attacks";

export function VTTPlanAttacks({
	scene,
	attacker,
	tokens,
	canSee,
	walls,
	boardRef,
	pickingTargetRef,
	userId,
	characterOwners,
	lead,
	tail,
}: {
	scene: VTTScene;
	attacker: VTTToken;
	tokens: readonly VTTToken[];
	canSee: (token: VTTToken) => boolean;
	walls: readonly VTTWall[];
	boardRef: RefObject<HTMLDivElement | null>;
	pickingTargetRef: RefObject<boolean>;
	userId: string;
	characterOwners: readonly VTTCharacterOwner[];
	/** Antes e depois de Ataques, enquanto ninguém está mirando. */
	lead?: ReactNode;
	tail?: ReactNode;
}) {
	const suggest = (lastId?: string | null) =>
		suggestAttackTarget(attacker, tokens.filter(canSee), lastId);
	const [phase, setPhase] = useState<"closed" | "panel" | "map">(() =>
		attackAsked(attacker.id) ? "panel" : "closed",
	);
	const [targetId, setTargetId] = useState<string | null>(() =>
		attackAsked(attacker.id) ? suggest() : null,
	);
	const backButton = useRef<HTMLButtonElement>(null);
	const viewport = useVTTStore((state) => state.viewport);
	const diagonalRule = useVTTStore((state) => state.diagonalRule);
	const candidates =
		phase === "closed"
			? []
			: tokens.filter(
					(token) =>
						token.id !== attacker.id &&
						token.sceneId === scene.id &&
						token.layer !== "map" &&
						canSee(token),
				);
	const target = candidates.find(({ id }) => id === targetId);
	const obstructed = Boolean(
		target && walls.some((wall) => wallBlocksRay(attacker, target, wall)),
	);
	const distance =
		target &&
		measureAttackDistance(
			{
				point: attacker,
				sizeCells: attacker.sizeCells,
				elevation: attacker.elevation,
			},
			{
				point: target,
				sizeCells: target.sizeCells,
				elevation: target.elevation,
			},
			scene,
			diagonalRule,
		);
	const x = (point: VTTToken) => viewport.x + point.x * viewport.scale;
	const y = (point: VTTToken) => viewport.y + point.y * viewport.scale;

	useLayoutEffect(() => {
		if (phase !== "map") return;
		pickingTargetRef.current = true;
		backButton.current?.focus({ preventScroll: true });
		function stopPicking(event: KeyboardEvent) {
			if (event.key !== "Escape") return;
			event.preventDefault();
			event.stopImmediatePropagation();
			setPhase("panel");
		}
		window.addEventListener("keydown", stopPicking, true);
		return () => {
			pickingTargetRef.current = false;
			window.removeEventListener("keydown", stopPicking, true);
		};
	}, [phase, pickingTargetRef]);

	function frameTarget(id: string) {
		const token = candidates.find((candidate) => candidate.id === id);
		const board = boardRef.current;
		if (!board || !token) return;
		const view = useVTTStore.getState();
		const screen = { width: board.clientWidth, height: board.clientHeight };
		if (!screen.width || !screen.height) return;
		const center = {
			x: (attacker.x + token.x) / 2,
			y: (attacker.y + token.y) / 2,
		};
		const visible = mobileAttackViewport(board, false);
		const space = visible?.height ?? screen.height;
		const span = visible
			? ((attacker.sizeCells + token.sizeCells) * scene.gridSize) / 2
			: 0;
		const zoom = Math.min(
			visible
				? Math.max(view.viewport.scale, (screen.width * 0.18) / scene.gridSize)
				: view.viewport.scale,
			(screen.width * 0.72) /
				Math.max(Math.abs(attacker.x - token.x) + span, scene.gridSize),
			(space * 0.64) /
				Math.max(Math.abs(attacker.y - token.y) + span, scene.gridSize),
		);
		const next = cameraCenteredOn(center, clampPlanZoom(zoom), screen);
		view.setViewport({ ...next, y: next.y + (visible?.offsetY ?? 0) });
	}

	return (
		<>
			{target && (
				<svg
					aria-hidden="true"
					className={cn(
						"pointer-events-none absolute inset-0 h-full w-full",
						obstructed ? "text-destructive" : "text-primary",
					)}
				>
					<line
						x1={x(attacker)}
						y1={y(attacker)}
						x2={x(target)}
						y2={y(target)}
						stroke="currentColor"
						strokeWidth="2"
						strokeDasharray={obstructed ? "6 5" : undefined}
					/>
					<circle
						cx={x(target)}
						cy={y(target)}
						r={Math.max(
							22,
							(target.sizeCells * scene.gridSize * viewport.scale) / 2 + 3,
						)}
						fill="none"
						stroke="currentColor"
						strokeWidth="2"
					/>
				</svg>
			)}
			{phase === "map" && (
				<div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
					{candidates.map((token) => (
						<Button
							key={token.id}
							type="button"
							variant="outline"
							size="touch"
							aria-label={`Mirar em ${token.name}`}
							className="pointer-events-auto absolute size-11 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary/80 bg-primary/15 p-0 hover:bg-primary/35"
							style={{ left: x(token), top: y(token) }}
							onClick={() => {
								setTargetId(token.id);
								setPhase("panel");
							}}
						/>
					))}
				</div>
			)}
			<div
				data-vtt-action-bar=""
				data-vtt-bar-wide=""
				{...stage("bar")}
				className={cn(
					"absolute z-20 flex w-fit max-w-full flex-wrap items-center justify-center gap-2",
					(phase !== "closed" || lead) &&
						"rounded-xl border border-border/70 bg-card/95 p-1.5 shadow-md backdrop-blur-md",
				)}
			>
				{phase !== "map" && lead}
				{phase === "map" && (
					<>
						<output className="px-2 text-center text-xs text-muted-foreground">
							Toque no alvo no mapa.
						</output>
						<button
							ref={backButton}
							type="button"
							data-vtt-back=""
							className={buttonVariants({ variant: "outline", size: "touch" })}
							onClick={() => setPhase("panel")}
						>
							Voltar aos ataques
						</button>
					</>
				)}
				<div
					data-vtt-attack-slot=""
					className={phase === "map" ? "hidden" : "contents"}
				>
					<VTTBoardAttacks
						scene={scene}
						token={attacker}
						userId={userId}
						characterOwners={characterOwners}
						targeting={{
							open: phase === "panel",
							targetId,
							candidates: candidates.map(
								({ id, name, x, y, layer, isHidden }) => ({
									id,
									name,
									point: { x, y },
									viewerHidden: layer === "gm" || isHidden,
								}),
							),
							targetDistance: distance,
							obstructed,
							onOpenChange: (open) => {
								if (open && phase === "closed") setTargetId(suggest(targetId));
								setPhase((current) =>
									open ? "panel" : current === "map" ? current : "closed",
								);
							},
							onPickOnBoard: () => setPhase("map"),
							onTargetChange: setTargetId,
							onFrameTarget: frameTarget,
							onResolved: (id, outcome, projectile) =>
								useVTTStore.getState().showAttackFeedback(scene.id, {
									attackerId: attacker.id,
									targetId: id,
									outcome,
									...(projectile && { projectile }),
								}),
						}}
					/>
				</div>
				{phase !== "map" && tail}
			</div>
		</>
	);
}
