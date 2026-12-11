import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import {
	type DiceAnimationScope,
	type LiveTableDice,
	watchLiveTableDice,
} from "@/lib/vtt/live-table-dice";
import { useRollStore } from "@/lib/vtt/roll-store";

const DiceTray = lazy(() => import("@/components/vtt-v2/studio-dice-tray"));
const MAX_ANIMATIONS = 4;

export function VTTLiveDice({ campaignId, sceneId, isGM }: DiceAnimationScope) {
	const [queue, setQueue] = useState<LiveTableDice[]>([]);
	const close = useCallback(() => setQueue((current) => current.slice(1)), []);

	useEffect(() => {
		const observe = watchLiveTableDice({ campaignId, sceneId, isGM });
		observe(useRollStore.getState(), Date.now());
		return useRollStore.subscribe((state, previous) => {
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
	}, [campaignId, sceneId, isGM]);

	const roll = queue[0];
	if (!roll) return null;
	return (
		<Suspense>
			<DiceTray
				key={roll.id}
				dice={roll.dice}
				total={roll.total}
				seed={roll.seed}
				onClose={close}
				viewportControls
				secret={roll.secret}
			/>
		</Suspense>
	);
}
