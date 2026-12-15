import { X } from "lucide-react";
import type { ReactNode } from "react";
import { BottomSheet } from "@/components/bottom-sheet";
import { Button } from "@/components/ui/button";
import { useRollStore } from "@/lib/vtt/roll-store";

export type BattleView = "attacks" | "map" | "details";

export const attackSheet = {
	className: "vtt-dialog overscroll-contain [overflow-wrap:anywhere]",
	overlayClassName: "bg-background/25 backdrop-blur-none",
};

type Props = {
	name?: string;
	busy: boolean;
	status: string;
	canPrepare: boolean;
	damageRollId?: string;
	details: boolean;
	onView: (view: BattleView) => void;
	onClose: () => void;
	children: ReactNode;
};

// Continua montado entre o envio da jogada, a bandeja de dados e o impacto.
// Só a ação explícita do jogador volta a abrir a folha sobre a cena.
export function VTTAttackDock({
	name,
	busy,
	status,
	canPrepare,
	damageRollId,
	details,
	onView,
	onClose,
	children,
}: Props) {
	const applied = useRollStore((s) =>
		damageRollId ? s.results[damageRollId]?.attackDamage?.applied : false,
	);
	const review = Boolean(name && children);
	const action = canPrepare ? "Preparar dano" : review ? "Detalhes" : "Ataques";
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
			<Button
				type="button"
				size="touch"
				variant={canPrepare ? "default" : "secondary"}
				className="px-2.5 text-xs focus-visible:ring-2 active:scale-[0.98]"
				disabled={busy}
				onClick={() => onView(review ? "details" : "attacks")}
			>
				{action}
			</Button>
			<Button
				type="button"
				size="icon-touch"
				variant="ghost"
				aria-label="Fechar ataques"
				onClick={onClose}
			>
				<X aria-hidden="true" />
			</Button>
			<BottomSheet
				{...attackSheet}
				open={details && review}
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
