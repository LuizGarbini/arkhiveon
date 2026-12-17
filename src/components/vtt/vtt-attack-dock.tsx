import { X } from "lucide-react";
import type { ReactNode } from "react";
import { BottomSheet } from "@/components/bottom-sheet";
import { Button, buttonVariants } from "@/components/ui/button";
import { useRollStore } from "@/lib/vtt/roll-store";
import { stage } from "@/lib/vtt/stage";

export type BattleView = "attacks" | "map" | "details";

export const attackSheet = {
	className:
		"vtt-dialog vtt-sheet-side overscroll-contain [overflow-wrap:anywhere]",
	overlayClassName: "bg-background/25 backdrop-blur-none",
};

type Props = {
	name?: string;
	busy: boolean;
	status: string;
	canPrepare: boolean;
	/** Dano de arma: rola direto, sem abrir a folha antes. */
	rollDamage?: { label: string; run: () => void };
	damageRollId?: string;
	details: boolean;
	/** No computador o detalhe abre logo acima da barra, sem folha. */
	inline?: boolean;
	onView: (view: BattleView) => void;
	onClose: () => void;
	children: ReactNode;
};

const READ_MS = 5000;

/** Com o dano aplicado não há mais o que fazer aqui: as ferramentas voltam. */
function closeAfterReading(button: HTMLButtonElement | null) {
	if (!button) return;
	const timer = window.setTimeout(() => button.click(), READ_MS);
	return () => window.clearTimeout(timer);
}

// Continua montado entre o envio da jogada, a bandeja de dados e o impacto.
// Só a ação explícita do jogador volta a abrir a folha sobre a cena.
export function VTTAttackDock({
	name,
	busy,
	status,
	canPrepare,
	rollDamage,
	damageRollId,
	details,
	inline = false,
	onView,
	onClose,
	children,
}: Props) {
	const applied = useRollStore((s) =>
		damageRollId ? s.results[damageRollId]?.attackDamage?.applied : false,
	);
	const review = Boolean(name && children);
	// No computador o detalhe já está aberto, com o botão dentro.
	const direct = !inline && review ? rollDamage : undefined;
	const action = direct
		? "Detalhes"
		: canPrepare
			? "Preparar dano"
			: review
				? "Detalhes"
				: "Ataques";
	return (
		<div
			className="flex w-full min-w-0 items-center gap-1"
			data-vtt-attack-dock=""
			data-vtt-focus-scope="board-attacks"
		>
			<output className="min-w-0 flex-1 pl-1.5">
				<span className="block truncate text-xs text-muted-foreground">
					{name ?? "Alvo fora da visão"}
				</span>
				<span className="block truncate text-sm font-semibold tabular-nums">
					{busy
						? "Rolando…"
						: !name
							? "Troque de alvo"
							: applied
								? "Dano aplicado"
								: status}
				</span>
			</output>
			{direct && (
				<Button
					type="button"
					size="touch"
					className="px-3 text-xs tabular-nums focus-visible:ring-2 active:scale-[0.98]"
					disabled={busy}
					onClick={direct.run}
				>
					{direct.label}
				</Button>
			)}
			<Button
				type="button"
				size="touch"
				variant={canPrepare && !direct ? "default" : "secondary"}
				className="px-2.5 text-xs focus-visible:ring-2 active:scale-[0.98]"
				disabled={busy}
				onClick={() =>
					onView(inline && details ? "map" : review ? "details" : "attacks")
				}
			>
				{inline && details ? "Recolher" : action}
			</Button>
			<button
				type="button"
				className={buttonVariants({ variant: "ghost", size: "icon-touch" })}
				aria-label="Fechar ataques"
				data-vtt-back=""
				ref={applied && !details ? closeAfterReading : undefined}
				onClick={onClose}
			>
				<X aria-hidden="true" />
			</button>
			{inline && details && review && (
				<section
					{...stage("over")}
					aria-label={canPrepare ? "Preparar dano" : "Resultado da jogada"}
					className="absolute inset-x-0 bottom-full mb-2 max-h-[45dvh] overflow-y-auto overscroll-contain rounded-xl border border-border/70 bg-card/95 p-3 shadow-xl backdrop-blur-md motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150"
				>
					{children}
					<Button
						size="touch"
						type="button"
						variant="ghost"
						className="mt-2"
						onClick={() => onView("attacks")}
					>
						Ataques
					</Button>
				</section>
			)}
			<BottomSheet
				{...attackSheet}
				open={!inline && details && review}
				data-vtt-focus-scope="board-attacks"
				onOpenChange={(open) => onView(open ? "details" : "map")}
				title={canPrepare ? "Preparar dano" : "Resultado da jogada"}
				subtitle={name}
			>
				{name && children}
				<div className="flex flex-wrap justify-between gap-1">
					<Button
						size="touch"
						type="button"
						variant="ghost"
						onClick={() => onView("attacks")}
					>
						Ataques
					</Button>
					<Button
						size="touch"
						type="button"
						variant="outline"
						onClick={() => onView("map")}
					>
						Voltar ao mapa
					</Button>
				</div>
			</BottomSheet>
		</div>
	);
}
