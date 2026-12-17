import { useMemo } from "react";
import { useAuth } from "@/lib/auth";
import { unseenMessages, useRollStore } from "@/lib/vtt/roll-store";
import { useVTTStore } from "@/lib/vtt/vtt-store";

/** Mensagens, narrações e sussurros que chegaram com a conversa fechada. */
export function useUnseenMessages() {
	const { user } = useAuth();
	const userId = user?.id;
	const sceneId = useVTTStore((s) => s.activeSceneId);
	const entries = useRollStore((s) => s.entries);
	const seenAt = useRollStore((s) => s.seenAt);
	const panelOpen = useRollStore((s) => s.panelOpen);
	const seenWhisperAt = useRollStore((s) => s.seenWhisperAt);
	return useMemo(
		() =>
			unseenMessages(
				{ entries, seenAt, panelOpen, seenWhisperAt },
				userId,
				sceneId,
			),
		[entries, seenAt, panelOpen, seenWhisperAt, userId, sceneId],
	);
}

export function unseenLabel(count: number, whispers: number): string {
	const total = count === 1 ? "1 mensagem nova" : `${count} mensagens novas`;
	if (!whispers) return total;
	if (whispers === count)
		return count === 1 ? "1 sussurro novo" : `${count} sussurros novos`;
	return `${total}, ${whispers === 1 ? "1 em sussurro" : `${whispers} em sussurro`}`;
}
