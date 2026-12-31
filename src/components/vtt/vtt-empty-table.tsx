import { Link } from "@tanstack/react-router";
import { ArrowRight, Compass, DoorOpen, MapPlus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import tavernMap from "@/components/vtt-v2/tavern-table-map.webp";
import { useVttV2Access } from "@/lib/vtt/vtt-v2-access";

const CHOICE =
	"group flex min-h-[44px] w-full flex-col overflow-hidden rounded-2xl border text-left outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none";

/** Mesa sem cena: o mestre escolhe por onde começar, o jogador espera. */
export function VTTEmptyTable({
	campaignId,
	isGM,
	onCreateScene,
}: {
	campaignId: string;
	isGM: boolean;
	onCreateScene: () => void;
}) {
	// Aventuras prontas moram na Mesa V2: só aparecem para quem foi liberado.
	const adventures = useVttV2Access(isGM ? campaignId : null) === true;
	if (!isGM)
		return (
			<Notice
				Icon={Compass}
				title="Aguardando a cena do mestre"
				text="Você já está na mesa. O mapa aparece aqui assim que o mestre mostrar uma cena."
			/>
		);
	return (
		<div className="absolute inset-x-0 bottom-0 top-28 overflow-y-auto px-4 py-6">
			<div className="mx-auto flex min-h-full w-full max-w-3xl flex-col justify-center">
				<h2 className="font-display text-center text-2xl font-bold text-balance text-foreground">
					Como a história começa?
				</h2>
				<div
					className={
						adventures
							? "mt-6 grid gap-4 sm:grid-cols-[1.35fr_1fr]"
							: "mx-auto mt-6 grid w-full max-w-sm gap-4"
					}
				>
					{adventures && (
						<a
							href={`/vtt-v2.html?campanha=${encodeURIComponent(campaignId)}&abrir=aventuras`}
							className={`${CHOICE} border-primary/40 bg-card-elevated hover:border-primary/70`}
						>
							<img
								src={tavernMap}
								alt=""
								className="h-32 w-full object-cover sm:h-44"
							/>
							<span className="flex flex-1 flex-col gap-1.5 p-4">
								<strong className="flex items-center gap-2 text-base font-bold text-foreground">
									Começar com uma aventura pronta
									<ArrowRight
										aria-hidden="true"
										className="size-4 shrink-0 text-primary"
									/>
								</strong>
								<span className="text-sm leading-relaxed text-muted-foreground">
									Três histórias curtas com mapas, inimigos e pistas já no
									lugar. Escolha uma e leve para esta mesa.
								</span>
							</span>
						</a>
					)}
					<button
						type="button"
						onClick={onCreateScene}
						className={`${CHOICE} border-border/70 bg-card hover:border-primary/45`}
					>
						<span
							aria-hidden="true"
							className="relative grid h-20 w-full place-items-center bg-background text-primary sm:h-44"
						>
							<span className="arcane-grid absolute inset-0 opacity-60" />
							<MapPlus className="relative size-8" />
						</span>
						<span className="flex flex-1 flex-col gap-1.5 p-4">
							<strong className="text-base font-bold text-foreground">
								Criar primeira cena
							</strong>
							<span className="text-sm leading-relaxed text-muted-foreground">
								Abra uma mesa em branco e use o seu próprio mapa.
							</span>
						</span>
					</button>
				</div>
			</div>
		</div>
	);
}

/** A campanha saiu da lista desta pessoa: não há cena a esperar. */
export function VTTNotMember() {
	return (
		<div className="relative h-svh bg-background">
			<Notice
				Icon={DoorOpen}
				title="Você não participa mais desta campanha"
				text="Seu acesso a esta mesa foi encerrado. Se foi engano, peça ao mestre um convite novo."
				action={
					<Link
						to="/dashboard"
						replace
						className={buttonVariants({ size: "touch", className: "px-5" })}
					>
						Voltar ao início
					</Link>
				}
			/>
		</div>
	);
}

function Notice({
	Icon,
	title,
	text,
	action,
}: {
	Icon: typeof Compass;
	title: string;
	text: string;
	action?: React.ReactNode;
}) {
	return (
		<div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
			<span
				aria-hidden="true"
				className="mb-4 rounded-2xl border border-border/70 bg-card-elevated p-4 text-primary"
			>
				<Icon className="size-8" />
			</span>
			<h2 className="font-display text-xl font-bold text-balance text-foreground">
				{title}
			</h2>
			<p className="mb-5 mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
				{text}
			</p>
			{action}
		</div>
	);
}
