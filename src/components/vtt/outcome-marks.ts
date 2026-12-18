import type { SaveVerdict } from "@/lib/vtt/token-outcomes";

export type OutcomeMark =
	| SaveVerdict
	| "hit"
	| "miss"
	| "critical"
	| "targeted";

/**
 * Palavra, desenho e cor dizem a mesma coisa. Cada par oposto (passou e falhou,
 * acertou e errou) tem silhueta própria: sem cor ou sem texto, ainda se lê.
 */
export const outcomeMarks: Record<
	OutcomeMark,
	{ label: string; caption?: string; icon: string; badge: string; edge: string }
> = {
	passed: {
		label: "Passou",
		icon: "M5 12.5l4.5 4.5L19 7.5",
		badge: "bg-emerald-400 text-background rounded-full",
		edge: "border-emerald-400/60",
	},
	failed: {
		label: "Falhou",
		icon: "M7 7l10 10M17 7L7 17",
		badge: "bg-destructive text-background rounded-md",
		edge: "border-destructive/65",
	},
	kept: {
		label: "Manteve",
		caption: "Concentração",
		icon: "M5 12.5l4.5 4.5L19 7.5",
		badge: "bg-emerald-400 text-background rounded-full",
		edge: "border-emerald-400/60",
	},
	lost: {
		label: "Perdeu",
		caption: "Concentração",
		icon: "M7 7l10 10M17 7L7 17",
		badge: "bg-destructive text-background rounded-md",
		edge: "border-destructive/65",
	},
	hit: {
		label: "Acertou",
		icon: "M12 3v5M12 16v5M3 12h5M16 12h5M12 12h.01",
		badge: "bg-foreground text-background rounded-full",
		edge: "border-foreground/45",
	},
	miss: {
		label: "Errou",
		icon: "M5 19L19 5",
		badge:
			"bg-muted text-foreground ring-1 ring-inset ring-foreground/50 rounded-full",
		edge: "border-border/70",
	},
	critical: {
		label: "Crítico",
		icon: "M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z",
		badge: "bg-primary text-primary-foreground rounded-full",
		edge: "border-primary",
	},
	targeted: {
		label: "Alvo do ataque",
		icon: "M12 5a7 7 0 100 14 7 7 0 000-14M12 2v4M12 18v4M2 12h4M18 12h4",
		badge: "bg-muted text-foreground rounded-full",
		edge: "border-border/70",
	},
};

export const outcomeChipClass =
	"flex items-center gap-1.5 whitespace-nowrap rounded-full border bg-background/95 py-1 pr-2.5 pl-1 text-sm font-semibold leading-5 text-foreground shadow-lg";

/** A marca dos erros é um losango: o desenho desfaz o giro do fundo. */
export const outcomeIconClass =
	"fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:3.2]";
export const outcomeBadgeClass = "grid size-5 shrink-0 place-items-center";
