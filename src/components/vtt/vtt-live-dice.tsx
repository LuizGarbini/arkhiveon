import { X } from "lucide-react";
import {
	lazy,
	Suspense,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	canPrewarmDiceWorker,
	createDiceWorkerCache,
	type DiceWorkerCache,
} from "@/components/vtt-v2/studio-dice-worker-client";
import { useRPGStore } from "@/lib/store";
import {
	type DiceAnimationScope,
	type LiveTableDice,
	watchLiveTableDice,
} from "@/lib/vtt/live-table-dice";
import { announceOutcome } from "@/lib/vtt/outcome-announcer";
import { clearNextStep, useRollNextStep } from "@/lib/vtt/roll-next-step";
import {
	expectRoll,
	openDiceTray,
	settleAllRolls,
	settleRoll,
} from "@/lib/vtt/roll-reveal";
import { useRollStore } from "@/lib/vtt/roll-store";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { outcomeMarks } from "./outcome-marks";
import { usePendingDamage } from "./use-pending-damage";
import { VTT_ATTACK_RESULT_MS } from "./vtt-attack-result";
import { VTTTargetedDamage } from "./vtt-targeted-damage";

const DiceTray = lazy(() => import("@/components/vtt-v2/studio-dice-tray"));
const MAX_QUEUED_ROLLS = 4;
const RETURN_RESULT_MS = 15_000;

type QueuedRoll = LiveTableDice & {
	resultOnly: boolean;
	displayUntil: number;
};

export function VTTLiveDice({
	campaignId,
	sceneId,
	isGM,
	viewerId,
	in3D = false,
}: DiceAnimationScope & { in3D?: boolean }) {
	const [queue, setQueue] = useState<QueuedRoll[]>([]);
	const [visible, setVisible] = useState(
		() => typeof document === "undefined" || !document.hidden,
	);
	const [workerCache] = useState(createDiceWorkerCache);
	useEffect(() => {
		if (!in3D || !visible || typeof matchMedia === "undefined") return;
		const motion = matchMedia("(prefers-reduced-motion: reduce)");
		// Evita disputar a primeira renderização da cena e o carregamento do mapa.
		let timer: ReturnType<typeof setTimeout> | undefined;
		function prepare() {
			clearTimeout(timer);
			if (motion.matches || !canPrewarmDiceWorker()) workerCache.deactivate();
			else timer = setTimeout(workerCache.activate, 400);
		}
		prepare();
		motion.addEventListener?.("change", prepare);
		return () => {
			clearTimeout(timer);
			motion.removeEventListener?.("change", prepare);
			workerCache.deactivate();
		};
	}, [in3D, visible, workerCache]);
	const settled = useRef<string | null>(null);
	const roll = queue[0];
	const settle = useCallback(() => {
		if (roll) settleRoll(roll.id);
		if (
			!roll?.attackFeedback ||
			roll.resultOnly ||
			document.hidden ||
			settled.current === roll.id
		)
			return;
		settled.current = roll.id;
		const { sceneId, ...feedback } = roll.attackFeedback;
		const feed = useRollStore.getState();
		const localOutcome = feed.results[roll.id]?.localAttackOutcome;
		const board = useVTTStore.getState();
		const outcome =
			feedback.outcome === "targeted" && localOutcome
				? localOutcome
				: feedback.outcome;
		board.showAttackFeedback(sceneId, { ...feedback, outcome });
		// Quem rolou já ouve o resultado no painel de ataque.
		const author = feed.entries.find(({ id }) => id === roll.id)?.authorId;
		const target = board.tokens.find(({ id }) => id === feedback.targetId);
		if (
			target &&
			outcome !== "targeted" &&
			author !== viewerId &&
			(isGM || (!target.isHidden && target.layer !== "gm"))
		)
			announceOutcome(target, [outcomeMarks[outcome].label]);
	}, [roll, viewerId, isGM]);
	const close = useCallback(() => {
		if (document.hidden) return;
		settle();
		setQueue((current) =>
			current[0]?.id === roll?.id ? current.slice(1) : current,
		);
	}, [roll, settle]);

	const feedback = useVTTStore((state) => state.attackFeedback);
	useEffect(() => {
		if (!feedback) return;
		const timer = window.setTimeout(
			() => useVTTStore.getState().clearAttackFeedback(feedback),
			Math.max(
				0,
				VTT_ATTACK_RESULT_MS - (performance.now() - feedback.started),
			),
		);
		return () => window.clearTimeout(timer);
	}, [feedback]);

	useEffect(() => {
		const observe = watchLiveTableDice({ campaignId, sceneId, isGM, viewerId });
		observe(useRollStore.getState(), Date.now());
		const closeTray = openDiceTray();
		const updateVisibility = () => {
			const hidden = document.hidden;
			const now = Date.now();
			setVisible(!hidden);
			setQueue((current) =>
				hidden
					? current.map((roll) => ({ ...roll, resultOnly: true }))
					: current.filter((roll) => roll.displayUntil > now),
			);
		};
		document.addEventListener("visibilitychange", updateVisibility);
		const unsubscribe = useRollStore.subscribe((state, previous) => {
			if (
				state.entries === previous.entries &&
				state.results === previous.results &&
				state.sessionId === previous.sessionId &&
				state.status === previous.status
			)
				return;
			const now = Date.now();
			const resultOnly = document.hidden;
			const rolls = observe(state, now).map((roll) => ({
				...roll,
				resultOnly,
				displayUntil: now + RETURN_RESULT_MS,
			}));
			const sessionChanged =
				previous.sessionId !== null && state.sessionId !== previous.sessionId;
			if (!sessionChanged && !rolls.length) return;
			for (const { id } of rolls) expectRoll(id);
			setQueue((current) => {
				const pending = sessionChanged ? [] : current;
				const next = resultOnly
					? [
							...pending.filter((roll) => roll.displayUntil > now),
							...rolls,
						].slice(-MAX_QUEUED_ROLLS)
					: [...pending, ...rolls].slice(0, MAX_QUEUED_ROLLS);
				// Sem lugar na bandeja, o resultado sobre a peça não espera por ela.
				queueMicrotask(() => {
					for (const roll of [...current, ...rolls])
						if (!next.includes(roll)) settleRoll(roll.id);
				});
				return next;
			});
		});
		return () => {
			unsubscribe();
			closeTray();
			settleAllRolls();
			document.removeEventListener("visibilitychange", updateVisibility);
		};
	}, [campaignId, sceneId, isGM, viewerId]);

	const previewing = useVTTStore((s) => s.isGM && !isGM);
	if (!visible || !roll || (roll.secret && !isGM)) return null;
	return (
		<LiveRoll
			key={roll.id}
			roll={roll}
			viewerId={viewerId}
			in3D={in3D}
			workerCache={workerCache}
			waiting={queue.length - 1}
			close={close}
			settle={settle}
			allowReview={!previewing}
		/>
	);
}

function LiveRoll({
	workerCache,
	in3D,
	roll,
	viewerId,
	waiting,
	close,
	settle,
	allowReview,
}: {
	in3D: boolean;
	workerCache: DiceWorkerCache;
	roll: QueuedRoll;
	viewerId?: string;
	waiting: number;
	close: () => void;
	settle: () => void;
	allowReview: boolean;
}) {
	const [reviewing, setReviewing] = useState(false);
	const entry = useRollStore((s) => s.entries.find((e) => e.id === roll.id));
	const result = useRollStore((s) => s.results[roll.id]);
	const session = useRollStore((s) => s.sessionId);
	// LiveRoll é montado por ID. Trocar a vista no meio da rolagem não
	// deve reiniciar o dado nem alterar o instante que já foi combinado.
	const [rolledAt] = useState(() =>
		in3D &&
		entry &&
		!roll.secret &&
		!roll.resultOnly &&
		(result?.attackCheck || result?.attackDamage)
			? Date.parse(entry.createdAt)
			: undefined,
	);
	const character = useRPGStore((s) =>
		entry?.characterId && !roll.secret
			? s.characters.find((c) => c.id === entry.characterId)?.characterName
			: undefined,
	);
	const player = useVTTStore((s) =>
		!roll.secret
			? s.onlineUsers.find((u) => u.userId === entry?.authorId)
			: undefined,
	);
	const author =
		character ||
		(entry?.authorId === viewerId
			? "Você"
			: player?.isGM
				? "Mestre"
				: player?.userName);
	const pending = usePendingDamage();
	const next = useRollNextStep((s) =>
		s.step?.rollId === roll.id ? s.step : null,
	);
	const canReview =
		allowReview && pending.has(roll.id) && result?.total === roll.total;
	const headline = roll.secret
		? undefined
		: [author, entry?.label].filter(Boolean).join(" · ");
	if (reviewing) {
		const applied =
			entry?.sessionId === session && result?.attackDamage?.applied;
		return (
			<Dialog
				open
				onOpenChange={(open) => {
					if (!open) close();
				}}
			>
				<DialogContent
					showCloseButton={false}
					overlayClassName="bg-background/40 backdrop-blur-none"
					className="vtt-dialog max-h-[calc(100dvh-2rem)] gap-1 overflow-y-auto p-5 sm:max-w-sm"
				>
					<DialogTitle className="pr-10 text-base outline-none">
						Revisar dano
					</DialogTitle>
					<DialogDescription className="break-words pr-8 text-xs [overflow-wrap:anywhere]">
						{roll.secret ? "Rolagem secreta" : headline || "Rolagem da mesa"} ·{" "}
						{roll.formula}
					</DialogDescription>
					<Button
						type="button"
						size="icon-touch"
						variant="ghost"
						aria-label="Fechar revisão"
						className="absolute right-2 top-2"
						onClick={close}
					>
						<X aria-hidden="true" />
					</Button>
					{canReview ? (
						<VTTTargetedDamage
							rollId={roll.id}
							sceneId={entry?.sceneId ?? null}
							onCancelReview={close}
							onApplied={close}
						/>
					) : (
						<output className="mt-2 text-sm">
							{applied
								? "Dano aplicado"
								: "Este dano não está mais disponível para revisão."}
						</output>
					)}
				</DialogContent>
			</Dialog>
		);
	}
	return (
		<Suspense>
			<DiceTray
				dice={roll.dice}
				total={roll.total}
				context={roll}
				headline={headline}
				seed={roll.seed}
				rolledAt={rolledAt}
				workerCache={workerCache}
				onClose={close}
				onSettle={settle}
				controls="stage"
				waiting={waiting}
				secret={roll.secret}
				resultOnly={roll.resultOnly}
				action={
					canReview
						? {
								label: "Revisar dano",
								name: "Revisar dano da rolagem",
								run: () => setReviewing(true),
							}
						: next
							? {
									label: next.label,
									run: () => {
										clearNextStep(roll.id);
										next.run();
										close();
									},
								}
							: undefined
				}
			/>
		</Suspense>
	);
}
