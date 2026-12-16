import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { VTTScene } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";

const LEAVE_MS = 500;

function readingTime(text: string) {
	return 4500 + text.length * 60;
}

/**
 * Nome do lugar e uma frase curta quando a mesa chega a uma cena. O jogador vê
 * ao entrar e a cada troca; o mestre, só quando troca a cena da mesa. Não
 * bloqueia toques e some sozinho.
 */
export function VTTSceneArrival({
	scene,
	isGM,
}: {
	scene: VTTScene;
	isGM: boolean;
}) {
	const liveId = useVTTStore(
		(state) => state.scenes.find(({ isActive }) => isActive)?.id,
	);
	const [seen, setSeen] = useState(isGM ? liveId : undefined);
	const [card, setCard] = useState<{
		id: string;
		name: string;
		text: string;
	} | null>(null);
	if (liveId && liveId === scene.id && liveId !== seen) {
		setSeen(liveId);
		setCard({ id: scene.id, name: scene.name, text: scene.arrivalText ?? "" });
	}
	if (!card || card.id !== scene.id) return null;
	return <ArrivalCard key={card.id} {...card} onDone={setCard} />;
}

function ArrivalCard({
	name,
	text,
	onDone,
}: {
	name: string;
	text: string;
	onDone: (card: null) => void;
}) {
	const [leaving, setLeaving] = useState(false);
	// Tempo real: o cartão sai sozinho depois da leitura.
	useEffect(() => {
		const stay = readingTime(text);
		const leave = window.setTimeout(() => setLeaving(true), stay);
		const done = window.setTimeout(() => onDone(null), stay + LEAVE_MS);
		return () => {
			window.clearTimeout(leave);
			window.clearTimeout(done);
		};
	}, [text, onDone]);

	return (
		<div className="pointer-events-none absolute inset-x-0 top-32 z-30 flex justify-center pr-3 pl-[4.75rem] sm:top-36 sm:px-24">
			<output
				data-testid="scene-arrival"
				data-vtt-scene-arrival=""
				className={cn(
					"block max-w-xl rounded-2xl border border-border/70 bg-background/90 px-6 py-4 text-center shadow-xl backdrop-blur-md sm:px-8 sm:py-5",
					"motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-2 motion-safe:duration-700",
					"motion-safe:transition-opacity motion-safe:duration-500",
					leaving && "opacity-0",
				)}
			>
				<span className="block text-balance font-display text-xl font-semibold text-foreground [overflow-wrap:anywhere] sm:text-2xl">
					{name}
				</span>
				{text && (
					<span className="mt-1.5 block text-pretty text-sm leading-relaxed text-foreground/80 [overflow-wrap:anywhere] sm:text-base">
						{text}
					</span>
				)}
			</output>
		</div>
	);
}
