import type { PilotCampaignRow, PilotKind } from "@/lib/admin/admin-api";
import { cn } from "@/lib/utils";

/**
 * Peças compartilhadas dos recursos por mesa (IA da Mesa, Biblioteca PDF e
 * Mesa V2). A tela que as usa é `resources-section.tsx`.
 */

const focusRing =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/** Classes dos inputs do /admin: placeholder legível e sem borda vermelha no erro. */
export const adminInputClass =
	"placeholder:text-muted-foreground! aria-invalid:border-primary! aria-invalid:ring-primary/30! dark:aria-invalid:border-primary!";

/** Botão primário roxo chapado, sem o gradiente do Button padrão. */
export const adminPrimaryButtonClass =
	"inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-transparent bg-primary bg-none px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-60";

export const PILOT_LABEL: Record<PilotKind, string> = {
	ia_mesa: "IA da Mesa",
	library: "Biblioteca PDF",
	vtt_v2: "Mesa V2",
};

export function pilotEnabled(row: PilotCampaignRow, pilot: PilotKind): boolean {
	if (pilot === "ia_mesa") return row.iaMesaEnabled;
	if (pilot === "library") return row.libraryEnabled;
	return row.vttV2Enabled;
}

export function shortCampaignId(id: string): string {
	return id.slice(0, 8);
}

export function PilotSwitch({
	row,
	pilot,
	busy,
	locked = false,
	onToggle,
	className,
}: {
	row: PilotCampaignRow;
	pilot: PilotKind;
	busy: boolean;
	/** Outro toggle está salvando: desabilita visualmente este também. */
	locked?: boolean;
	onToggle: (row: PilotCampaignRow, pilot: PilotKind) => void;
	className?: string;
}) {
	const enabled = pilotEnabled(row, pilot);
	return (
		<button
			type="button"
			role="switch"
			aria-checked={enabled}
			aria-label={`${PILOT_LABEL[pilot]} de ${row.campaignName}`}
			aria-busy={busy || undefined}
			disabled={busy || locked}
			data-pilot-switch={pilot}
			onClick={() => onToggle(row, pilot)}
			className={cn(
				"inline-flex min-h-[44px] items-center justify-between gap-2.5 rounded-lg border px-3 text-xs font-medium transition-colors disabled:opacity-60",
				enabled
					? "border-primary/40 bg-primary-muted text-foreground"
					: "border-border bg-secondary text-muted-foreground hover:text-foreground",
				focusRing,
				className,
			)}
		>
			<span className="truncate">{PILOT_LABEL[pilot]}</span>
			<span className="flex items-center gap-1.5">
				<span
					aria-hidden="true"
					className={cn(
						"relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors",
						enabled ? "border-primary bg-primary" : "border-border bg-muted",
					)}
				>
					<span
						className={cn(
							"absolute size-3.5 rounded-full transition-[left]",
							enabled
								? "left-[18px] bg-primary-foreground"
								: "left-[3px] bg-muted-foreground",
						)}
					/>
				</span>
				<span className="w-[58px] text-left">
					{busy ? "Salvando..." : enabled ? "Ativo" : "Inativo"}
				</span>
			</span>
		</button>
	);
}
