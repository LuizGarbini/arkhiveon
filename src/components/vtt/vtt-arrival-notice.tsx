import { Footprints } from "lucide-react";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import type { VTTScene } from "@/lib/vtt/types";
import { isVisionToken } from "@/lib/vtt/vision";
import { sceneVisionReady, useVTTStore } from "@/lib/vtt/vtt-store";

/**
 * Sem ninguém do grupo na cena não há visão, e o jogador veria só preto.
 * Diz o motivo e leva à lista de personagens.
 */
export function VTTArrivalNotice({ scene }: { scene: VTTScene }) {
	const isGM = useVTTStore((s) => s.isGM);
	const ready = useVTTStore(sceneVisionReady);
	const rosterOpen = useVTTStore((s) => s.showRosterDrawer);
	const setRosterOpen = useVTTStore((s) => s.setShowRosterDrawer);
	const tokens = useVTTStore((s) => s.tokens);
	const someoneSees = useMemo(
		() =>
			tokens.some(
				(token) => token.sceneId === scene.id && isVisionToken(token),
			),
		[tokens, scene.id],
	);
	if (
		isGM ||
		!ready ||
		rosterOpen ||
		someoneSees ||
		!scene.fogEnabled ||
		!scene.fogExploration
	)
		return null;

	return (
		<div className="pointer-events-none absolute inset-x-0 top-1/2 z-20 flex -translate-y-1/2 justify-center pl-20 pr-4 sm:px-20">
			<section
				aria-label="Ninguém do grupo está nesta cena"
				// A espera evita piscar enquanto as peças ainda chegam.
				className="pointer-events-auto flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl border border-border/70 bg-card-elevated/95 p-5 text-center shadow-xl backdrop-blur-md animate-in fade-in fill-mode-backwards delay-700"
			>
				<Footprints aria-hidden="true" className="size-7 text-primary" />
				<h2 className="text-balance font-display text-lg font-semibold">
					Ninguém do grupo está em cena
				</h2>
				<p className="text-pretty text-sm text-muted-foreground">
					O mapa aparece quando um personagem entra. Coloque o seu ou espere o
					mestre.
				</p>
				<Button type="button" size="touch" onClick={() => setRosterOpen(true)}>
					Escolher personagem
				</Button>
			</section>
		</div>
	);
}
