import { Link } from "@tanstack/react-router";
import { ArrowRight, Compass } from "lucide-react";
import { useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { readLiveScene } from "@/lib/join-campaign";
import { cn } from "@/lib/utils";
import { DashboardHeroSeats } from "./dashboard-hero-seats";

/** Onde se joga: a primeira coisa do painel, para o mestre e para o jogador. */
export function DashboardTableEntry({
	campaignId,
	isViewer,
}: {
	campaignId: string | null;
	isViewer: boolean;
}) {
	const [live, setLive] = useState<{
		campaignId: string;
		scene: string | null;
	} | null>(null);

	// Leitura externa: a cena em jogo muda fora do painel.
	useEffect(() => {
		if (!campaignId) return;
		let left = false;
		const read = () => {
			if (document.visibilityState !== "visible") return;
			void readLiveScene(campaignId).then((scene) => {
				if (!left) setLive({ campaignId, scene });
			});
		};
		read();
		document.addEventListener("visibilitychange", read);
		return () => {
			left = true;
			document.removeEventListener("visibilitychange", read);
		};
	}, [campaignId]);

	if (!campaignId) return null;
	const known = live?.campaignId === campaignId;
	const scene = known ? live.scene : null;

	return (
		<>
			<section
				aria-label="Mesa de jogo"
				data-dash-section="table-entry"
				className="flex flex-col gap-3 rounded-2xl border border-border bg-card-elevated p-4 shadow-sm sm:flex-row sm:items-center sm:gap-4"
			>
				<div className="flex min-w-0 flex-1 items-center gap-3">
					<span
						aria-hidden="true"
						className="grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-foreground/5 text-muted-foreground"
					>
						<Compass className="size-5" />
					</span>
					<div className="min-w-0">
						<h2 className="font-display text-base font-bold text-foreground [overflow-wrap:anywhere]">
							{scene ?? "Mesa de jogo"}
						</h2>
						<p className="flex min-h-5 items-center gap-1.5 text-sm text-muted-foreground">
							{scene
								? "Cena atual da mesa"
								: !known
									? "Mapas, fichas e dados da sessão"
									: isViewer
										? "O mestre ainda não mostrou uma cena"
										: "Nenhuma cena em jogo"}
						</p>
					</div>
				</div>
				<Link
					to="/campaigns/$campaignId/vtt"
					params={{ campaignId }}
					className={cn(
						buttonVariants({ size: "touch" }),
						"w-full px-5 motion-reduce:transition-none sm:w-auto",
					)}
				>
					Entrar na mesa
					<ArrowRight aria-hidden="true" />
				</Link>
			</section>
			{/* Antes de entrar, quem não tem herói escolhe um. */}
			<DashboardHeroSeats />
		</>
	);
}
