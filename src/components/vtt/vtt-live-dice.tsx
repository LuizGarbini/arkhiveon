import {
	lazy,
	Suspense,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import {
	type DiceAnimationScope,
	type LiveTableDice,
	watchLiveTableDice,
} from "@/lib/vtt/live-table-dice";
import { useRollStore } from "@/lib/vtt/roll-store";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { VTT_ATTACK_RESULT_MS } from "./vtt-attack-result";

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
}: DiceAnimationScope) {
	const [queue, setQueue] = useState<QueuedRoll[]>([]);
	const [visible, setVisible] = useState(
		() => typeof document === "undefined" || !document.hidden,
	);
	const settled = useRef<string | null>(null);
	const roll = queue[0];
	const settle = useCallback(() => {
		if (
			!roll?.attackFeedback ||
			roll.resultOnly ||
			document.hidden ||
			settled.current === roll.id
		)
			return;
		settled.current = roll.id;
		const { sceneId, ...feedback } = roll.attackFeedback;
		const localOutcome =
			useRollStore.getState().results[roll.id]?.localAttackOutcome;
		useVTTStore
			.getState()
			.showAttackFeedback(
				sceneId,
				feedback.outcome === "targeted" && localOutcome
					? { ...feedback, outcome: localOutcome }
					: feedback,
			);
	}, [roll]);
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
			setQueue((current) => {
				const pending = sessionChanged ? [] : current;
				return resultOnly
					? [
							...pending.filter((roll) => roll.displayUntil > now),
							...rolls,
						].slice(-MAX_QUEUED_ROLLS)
					: [...pending, ...rolls].slice(0, MAX_QUEUED_ROLLS);
			});
		});
		return () => {
			unsubscribe();
			document.removeEventListener("visibilitychange", updateVisibility);
		};
	}, [campaignId, sceneId, isGM, viewerId]);

	if (!visible || !roll) return null;
	return (
		<Suspense>
			<DiceTray
				key={roll.id}
				dice={roll.dice}
				total={roll.total}
				context={roll}
				seed={roll.seed}
				onClose={close}
				onSettle={settle}
				viewportControls
				waiting={queue.length - 1}
				secret={roll.secret}
				resultOnly={roll.resultOnly}
			/>
		</Suspense>
	);
}
