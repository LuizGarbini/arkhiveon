import { Lock, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useRPGStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { isNarration } from "@/lib/vtt/feed-line";
import { openRightPanel } from "@/lib/vtt/right-panel";
import { type TableFeedEntry, useRollStore } from "@/lib/vtt/roll-store";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { useUnseenMessages } from "./use-unseen-messages";

/** Tempo para ler: um mínimo, mais o tamanho da fala, com teto. */
function readingTime(message: string) {
	return Math.min(16_000, 5000 + message.length * 55);
}

/**
 * A última fala sobre o mapa para quem está com a conversa fechada. Some sozinha
 * e continua contada no botão até a conversa ser aberta.
 */
export function VTTFeedNotice({ in3D }: { in3D: boolean }) {
	const unseen = useUnseenMessages();
	const [done, setDone] = useState<string | null>(null);
	const entry = unseen.at(-1);
	if (!entry || entry.id === done) return null;
	return (
		<Notice
			key={entry.id}
			entry={entry}
			in3D={in3D}
			waiting={unseen.length - 1}
			onDone={setDone}
		/>
	);
}

function Notice({
	entry,
	in3D,
	waiting,
	onDone,
}: {
	entry: TableFeedEntry;
	in3D: boolean;
	waiting: number;
	onDone: (id: string) => void;
}) {
	const [held, setHeld] = useState(false);
	const message = entry.message ?? "";
	const character = useRPGStore((s) =>
		entry.characterId
			? s.characters.find((c) => c.id === entry.characterId)?.characterName
			: undefined,
	);
	const online = useVTTStore((s) =>
		s.onlineUsers.find((user) => user.userId === entry.authorId),
	);
	const member = useRollStore((s) =>
		s.members.find((item) => item.userId === entry.authorId),
	);
	const master = member ? member.role === "owner" : Boolean(online?.isGM);
	const whisper = entry.kind === "whisper";
	const narration = isNarration(entry, master);
	const author =
		character ??
		(master ? "Mestre" : (online?.userName ?? member?.handle ?? "Jogador"));

	// Tempo real: a fala sai sozinha, e espera enquanto alguém aponta para ela.
	useEffect(() => {
		if (held) return;
		const timer = window.setTimeout(
			() => onDone(entry.id),
			readingTime(message),
		);
		return () => window.clearTimeout(timer);
	}, [held, message, entry.id, onDone]);

	return (
		<div
			className={cn(
				"pointer-events-none absolute inset-x-0 z-[32] flex justify-center pr-3 pl-[4.75rem] lg:pl-3",
				// No 3D, a faixa do personagem ocupa o lugar logo acima da câmera.
				in3D ? "bottom-[10rem]" : "bottom-[8.5rem]",
			)}
		>
			<output
				data-testid="feed-notice"
				onPointerEnter={() => setHeld(true)}
				onPointerLeave={() => setHeld(false)}
				onFocus={() => setHeld(true)}
				onBlur={() => setHeld(false)}
				className={cn(
					"pointer-events-auto flex w-full max-w-lg items-start gap-1 rounded-2xl border bg-background/90 p-1 shadow-xl backdrop-blur-md",
					"motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-300",
					whisper ? "border-dashed border-primary/60" : "border-border/70",
				)}
			>
				<button
					type="button"
					onClick={() => openRightPanel("feed")}
					className="min-h-11 min-w-0 flex-1 cursor-pointer rounded-xl px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary"
				>
					<span className="flex items-center gap-1.5 text-xs text-muted-foreground">
						{whisper && (
							<Lock className="size-3 shrink-0 text-primary" aria-hidden />
						)}
						<span className="min-w-0 truncate">
							{narration
								? "Narração do mestre"
								: whisper
									? `${author} sussurrou ${(entry.recipientIds?.length ?? 0) > 1 ? "para alguns de vocês" : "só para você"}`
									: author}
						</span>
						{waiting > 0 && (
							<span className="ml-auto shrink-0 tabular-nums">
								mais {waiting}
							</span>
						)}
					</span>
					<span
						className={cn(
							"mt-0.5 line-clamp-4 whitespace-pre-wrap text-pretty text-foreground [overflow-wrap:anywhere]",
							narration ? "text-base leading-relaxed" : "text-sm",
							whisper && "italic",
						)}
					>
						{message}
					</span>
					<span className="sr-only">. Abrir a conversa.</span>
				</button>
				<button
					type="button"
					aria-label="Fechar aviso"
					onClick={() => onDone(entry.id)}
					className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary"
				>
					<X className="size-4" aria-hidden />
				</button>
			</output>
		</div>
	);
}
