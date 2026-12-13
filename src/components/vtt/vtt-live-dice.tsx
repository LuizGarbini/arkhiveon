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
const MAX_ANIMATIONS = 4;

export function VTTLiveDice({
	campaignId,
	sceneId,
	isGM,
	viewerId,
}: DiceAnimationScope) {
	const [queue, setQueue] = useState<LiveTableDice[]>([]);
	const settled = useRef<string | null>(null);
	const roll = queue[0];
	const settle = useCallback(() => {
		if (!roll?.attackFeedback || settled.current === roll.id) return;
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
		const clearInBackground = () => {
			if (document.hidden) setQueue([]);
		};
		document.addEventListener("visibilitychange", clearInBackground);
		const unsubscribe = useRollStore.subscribe((state, previous) => {
			if (
				state.entries === previous.entries &&
				state.results === previous.results &&
				state.sessionId === previous.sessionId &&
				state.status === previous.status
			)
				return;
			const rolls = observe(state, Date.now());
			const sessionChanged =
				previous.sessionId !== null && state.sessionId !== previous.sessionId;
			if (sessionChanged) {
				setQueue(document.hidden ? [] : rolls.slice(0, MAX_ANIMATIONS));
				return;
			}
			if (!rolls.length || document.hidden) return;
			setQueue((current) => [...current, ...rolls].slice(0, MAX_ANIMATIONS));
		});
		return () => {
			unsubscribe();
			document.removeEventListener("visibilitychange", clearInBackground);
		};
	}, [campaignId, sceneId, isGM, viewerId]);

	if (!roll) return null;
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
			/>
		</Suspense>
	);
}
