import { TriangleAlert } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { Button } from "@/components/ui/button";
import { loupePlace } from "@/components/vtt/drag-loupe";
import { cn } from "@/lib/utils";
import { askAttack } from "@/lib/vtt/attack-target";
import { getTokenVitals } from "@/lib/vtt/character-hp";
import { useCombatStore } from "@/lib/vtt/combat-store";
import { snapToGrid } from "@/lib/vtt/grid-math";
import { moveDistance } from "@/lib/vtt/move-history";
import type { VTTCharacterOwner } from "@/lib/vtt/permissions";
import { formatDistance } from "@/lib/vtt/ruler-path";
import { stage } from "@/lib/vtt/stage";
import { shownTokenAvatarUrl } from "@/lib/vtt/token-avatar";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import type { VTTWall } from "@/lib/vtt/walls";
import { useOffTurn } from "./use-off-turn";
import {
	type SpawnToken,
	useOwnCharacterEntry,
} from "./use-own-character-entry";
import { ownsPlayableToken } from "./use-player-turn";
import { type TurnMovement, useTurnMovement } from "./use-turn-movement";
import { useArrivalNotice } from "./vtt-arrival-notice";
import { useLastOwnToken, VTTSwitchToken } from "./vtt-own-tokens";
import { VTTPlanAttacks } from "./vtt-plan-attacks";
import { VTTPlayerCard } from "./vtt-player-card";
import { VTTQuickTests } from "./vtt-quick-saves";
import { VTTSpellsButton, VTTTurnAction } from "./vtt-turn-action";

/** Meio centímetro de arredondamento não vira aviso. */
const over = ({ spent, total }: TurnMovement) => spent > total + 0.001;

/**
 * Tudo o que serve para jogar com a peça na planta: a faixa do personagem, os
 * ataques, os testes e a distância durante o arrasto. Os avisos informam e
 * nunca bloqueiam: quem decide é a mesa.
 */
export function VTTPlanPlay({
	scene,
	attacker,
	tokens,
	canSee,
	walls,
	boardRef,
	pickingTargetRef,
	userId,
	characterOwners,
	canManage,
	dragFrom,
	loupeTop,
	linkedSheetHp,
	tokenAvatars,
	onLocate,
	onSpawnToken,
}: {
	scene: VTTScene;
	attacker?: VTTToken;
	tokens: readonly VTTToken[];
	canSee: (token: VTTToken) => boolean;
	walls: readonly VTTWall[];
	boardRef: RefObject<HTMLDivElement | null>;
	pickingTargetRef: RefObject<boolean>;
	userId: string;
	characterOwners: readonly VTTCharacterOwner[];
	canManage: boolean;
	/** Onde estava a peça que está sendo arrastada agora. */
	dragFrom?: { id: string; x: number; y: number };
	/** Arrasto com o dedo: onde começa a área livre, para desviar da lupa. */
	loupeTop?: number;
	linkedSheetHp: string;
	tokenAvatars: ReadonlyMap<string, string | null>;
	onLocate: (token: VTTToken) => void;
	onSpawnToken?: SpawnToken;
}) {
	const { movement } = useTurnMovement(scene, attacker);
	const offTurn = useOffTurn(scene.id, attacker?.id);
	const player = !canManage && scene.isActive;
	const own = player
		? tokens.filter((token) =>
				// Travada pelo mestre, a peça continua sendo da pessoa: a faixa a
				// mostra, em vez de oferecer colocar outra igual.
				ownsPlayableToken(
					{ ...token, isLocked: false },
					scene.id,
					userId,
					characterOwners,
				),
			)
		: [];
	const current = useLastOwnToken(own, attacker?.id);
	const turnTokenId = useCombatStore((state) =>
		state.sceneId === scene.id && state.round !== null
			? state.combatants.find(({ id }) => id === state.turnId)?.tokenId
			: undefined,
	);
	const myTurn = Boolean(current && turnTokenId === current.id);
	const choose = (id: string) => {
		const token = own.find((item) => item.id === id);
		if (!token) return;
		useVTTStore.getState().setSelectedTokenIds([id]);
		onLocate(token);
	};
	const card = (token: VTTToken) => {
		const portrait = shownTokenAvatarUrl(token, tokenAvatars) ?? undefined;
		return (
			<VTTPlayerCard
				token={{
					name: token.name,
					portrait,
					figure: portrait ? undefined : (token.figure ?? undefined),
					vitals: getTokenVitals(token, linkedSheetHp) ?? undefined,
				}}
				onLocate={() => choose(token.id)}
				onSheet={() => useVTTStore.getState().setShowCharacterSheetId(token.id)}
			/>
		);
	};
	const dragged = dragFrom && tokens.find((token) => token.id === dragFrom.id);

	return (
		<>
			{dragged && dragFrom && (
				<DragDistance
					scene={scene}
					token={dragged}
					from={dragFrom}
					loupeTop={loupeTop}
					movement={movement}
					offTurn={offTurn && !canManage}
				/>
			)}
			{attacker ? (
				<VTTPlanAttacks
					key={`${scene.id}:${attacker.id}`}
					scene={scene}
					attacker={attacker}
					tokens={tokens}
					canSee={canSee}
					walls={walls}
					boardRef={boardRef}
					pickingTargetRef={pickingTargetRef}
					userId={userId}
					characterOwners={characterOwners}
					lead={
						own.includes(attacker) || movement ? (
							<>
								{own.includes(attacker) && card(attacker)}
								{movement && (
									<MovementSpent
										movement={movement}
										unit={scene.gridScaleUnit}
									/>
								)}
							</>
						) : undefined
					}
					tail={
						own.includes(attacker) && (
							<>
								<VTTSpellsButton tokenId={attacker.id} />
								<VTTQuickTests
									campaignId={scene.campaignId}
									tokenId={attacker.id}
									userId={userId}
									characterOwners={characterOwners}
								/>
								<Button
									type="button"
									variant="ghost"
									size="touch"
									className="px-2.5 text-xs"
									aria-label={`Mais opções de ${attacker.name}`}
									onClick={() =>
										useVTTStore.getState().setActiveTokenIdForMenu(attacker.id)
									}
								>
									Mais
								</Button>
								<VTTSwitchToken
									compact
									tokens={own}
									currentId={attacker.id}
									onChoose={choose}
								/>
							</>
						)
					}
				/>
			) : current ? (
				<PlayerBar>
					<div className="flex min-w-0 grow basis-0 max-sm:min-w-[16.25rem] [&>*]:max-sm:w-full">
						{card(current)}
					</div>
					{myTurn && (
						<VTTTurnAction
							token={current}
							onAttack={() => {
								askAttack(current.id);
								choose(current.id);
							}}
						/>
					)}
					<VTTSwitchToken
						tokens={own}
						currentId={current.id}
						onChoose={choose}
					/>
				</PlayerBar>
			) : player ? (
				<MissingCharacter scene={scene} onSpawnToken={onSpawnToken} />
			) : null}
		</>
	);
}

function PlayerBar({ children }: { children: ReactNode }) {
	return (
		<div
			data-vtt-action-bar=""
			data-vtt-player-entry=""
			data-vtt-bar-wide=""
			{...stage("bar")}
			className="absolute z-20 flex w-fit max-w-[calc(100%-1.5rem)] flex-wrap items-center justify-center gap-2 rounded-xl border border-border/70 bg-card/95 p-1.5 shadow-md backdrop-blur-md"
		>
			{children}
		</div>
	);
}

/** O grupo já está jogando e a peça desta pessoa ainda não entrou na cena. */
function MissingCharacter({
	scene,
	onSpawnToken,
}: {
	scene: VTTScene;
	onSpawnToken?: SpawnToken;
}) {
	const noticed = useArrivalNotice(scene);
	const rosterOpen = useVTTStore((state) => state.showRosterDrawer);
	const entry = useOwnCharacterEntry(scene, onSpawnToken);
	if (noticed || rosterOpen || entry.unknown) return null;
	return (
		<PlayerBar>
			<output className="max-w-64 px-1.5 text-xs text-muted-foreground">
				{entry.error ??
					(entry.arrived
						? `Seu personagem chegou: ${entry.name ?? "escolha qual entra"}.`
						: entry.waiting
							? "Pedido enviado ao mestre. A ficha aparece aqui quando chegar."
							: entry.name
								? `${entry.name} ainda não está nesta cena.`
								: entry.needsCharacter
									? "Você ainda não tem personagem."
									: "Seu personagem ainda não está nesta cena.")}
			</output>
			{!entry.waiting && (
				<Button
					type="button"
					size="touch"
					disabled={entry.pending}
					onClick={() => void entry.action.run()}
				>
					{entry.action.label}
				</Button>
			)}
		</PlayerBar>
	);
}

function MovementSpent({
	movement,
	unit,
}: {
	movement: TurnMovement;
	unit: VTTScene["gridScaleUnit"];
}) {
	const beyond = over(movement);
	return (
		<output
			className={cn(
				"flex items-center gap-1 px-1.5 text-xs tabular-nums",
				beyond ? "font-medium text-destructive" : "text-muted-foreground",
			)}
		>
			{beyond && <TriangleAlert aria-hidden="true" className="size-3.5" />}
			<span className="max-sm:sr-only">Andou</span>{" "}
			{formatDistance(movement.spent, unit)} de{" "}
			{formatDistance(movement.total, unit)}
		</output>
	);
}

function DragDistance({
	scene,
	token,
	from,
	loupeTop,
	movement,
	offTurn,
}: {
	scene: VTTScene;
	token: VTTToken;
	from: { x: number; y: number };
	loupeTop?: number;
	movement: TurnMovement | null;
	offTurn: boolean;
}) {
	const viewport = useVTTStore((state) => state.viewport);
	const diagonalRule = useVTTStore((state) => state.diagonalRule);
	// A mesma casa em que a peça cai se a pessoa soltar agora.
	const to = snapToGrid(
		token,
		scene.gridType,
		scene.gridSize,
		token.sizeCells,
		{ x: scene.gridOffsetX ?? 0, y: scene.gridOffsetY ?? 0 },
	);
	const distance = moveDistance(from, to, scene, diagonalRule);
	if (!(distance > 0)) return null;
	const unit = scene.gridScaleUnit;
	const route = movement && { ...movement, spent: movement.spent + distance };
	const beyond = Boolean(route && over(route));
	const screen = ({ x, y }: { x: number; y: number }) => ({
		x: viewport.x + x * viewport.scale,
		y: viewport.y + y * viewport.scale,
	});
	const start = screen(from);
	const end = screen(to);
	const label = screen(token);
	const loupe =
		loupeTop === undefined
			? null
			: loupePlace(label, window.innerWidth, loupeTop);
	const radius = (token.sizeCells * scene.gridSize * viewport.scale) / 2;
	const note = beyond
		? "Acima do deslocamento"
		: offTurn
			? "Ainda não é a sua vez"
			: null;
	return (
		<div
			data-vtt-drag-distance=""
			className={cn(
				"pointer-events-none absolute inset-0 z-20 overflow-hidden",
				beyond ? "text-destructive" : "text-primary",
			)}
		>
			<svg aria-hidden="true" className="absolute inset-0 h-full w-full">
				<line
					x1={start.x}
					y1={start.y}
					x2={end.x}
					y2={end.y}
					stroke="currentColor"
					strokeWidth="2"
					strokeDasharray="6 5"
					strokeLinecap="round"
				/>
				<circle cx={start.x} cy={start.y} r="4" fill="currentColor" />
			</svg>
			<output
				className={cn(
					"absolute flex -translate-x-1/2 -translate-y-full flex-col items-center rounded-lg border bg-card/95 px-2.5 py-1 text-center shadow-md backdrop-blur-md",
					beyond ? "border-destructive/60" : "border-border/70",
				)}
				style={{
					left: `clamp(5.5rem, ${loupe?.x ?? label.x}px, calc(100% - 5.5rem))`,
					top: loupe
						? `${loupe.labelBottom}px`
						: `max(calc(var(--vtt-stage-head) + var(--vtt-stage-turn, 0px) + 3.5rem), ${label.y - radius - 14}px)`,
				}}
			>
				<span className="text-sm font-semibold tabular-nums whitespace-nowrap">
					{route
						? `${formatDistance(route.spent, unit)} de ${formatDistance(route.total, unit)}`
						: formatDistance(distance, unit)}
				</span>
				{note && (
					<span className="text-[11px] whitespace-nowrap text-foreground">
						{note}
					</span>
				)}
			</output>
		</div>
	);
}
