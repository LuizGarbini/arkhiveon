import { Footprints } from "lucide-react";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import type { VTTScene } from "@/lib/vtt/types";
import { isVisionToken } from "@/lib/vtt/vision";
import { sceneVisionReady, useVTTStore } from "@/lib/vtt/vtt-store";
import {
	type SpawnToken,
	useOwnCharacterEntry,
} from "./use-own-character-entry";

/** Sem ninguém do grupo na cena não há visão, e o jogador veria só preto. */
export function useArrivalNotice(scene: VTTScene) {
	const isGM = useVTTStore((s) => s.isGM);
	const ready = useVTTStore(sceneVisionReady);
	const rosterOpen = useVTTStore((s) => s.showRosterDrawer);
	const tokens = useVTTStore((s) => s.tokens);
	const someoneSees = useMemo(
		() =>
			tokens.some(
				(token) => token.sceneId === scene.id && isVisionToken(token),
			),
		[tokens, scene.id],
	);
	return (
		!isGM &&
		ready &&
		!rosterOpen &&
		!someoneSees &&
		scene.fogEnabled &&
		scene.fogExploration
	);
}

/**
 * Diz por que a tela está escura e o próximo passo: colocar o personagem ou,
 * sem ficha, pedir uma ao mestre.
 */
export function VTTArrivalNotice({
	scene,
	onSpawnToken,
}: {
	scene: VTTScene;
	onSpawnToken?: SpawnToken;
}) {
	const shown = useArrivalNotice(scene);
	const entry = useOwnCharacterEntry(scene, onSpawnToken);
	if (!shown || entry.unknown) return null;

	return (
		<div className="pointer-events-none absolute inset-x-0 top-1/2 z-20 flex -translate-y-1/2 justify-center px-4 sm:px-20 [@media(max-height:500px)]:top-16 [@media(max-height:500px)]:translate-y-0">
			<section
				aria-label="Ninguém do grupo está nesta cena"
				// A espera evita piscar enquanto as peças ainda chegam.
				className="pointer-events-auto flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl border border-border/70 bg-card-elevated/95 p-5 text-center shadow-xl backdrop-blur-md animate-in fade-in fill-mode-backwards delay-700 [@media(max-height:500px)]:max-w-md [@media(max-height:500px)]:gap-2 [@media(max-height:500px)]:p-3"
			>
				<Footprints
					aria-hidden="true"
					className="size-7 text-primary [@media(max-height:500px)]:hidden"
				/>
				<h2 className="text-balance font-display text-lg font-semibold">
					{entry.arrived
						? `Seu personagem chegou${entry.name ? `: ${entry.name}` : ""}`
						: "Ninguém do grupo está em cena"}
				</h2>
				<p className="text-pretty text-sm text-muted-foreground">
					{entry.waiting
						? "Pedido enviado ao mestre. Pode ficar aqui: a tela avisa quando o personagem chegar."
						: entry.needsCharacter
							? "O mapa aparece quando um personagem entra, e quem cria o seu é o mestre."
							: entry.arrived
								? "Coloque no mapa para começar a jogar."
								: "O mapa aparece quando um personagem entra. Coloque o seu ou espere o mestre."}
				</p>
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
				{entry.error && (
					<p role="alert" className="text-sm text-destructive">
						{entry.error}
					</p>
				)}
			</section>
		</div>
	);
}
