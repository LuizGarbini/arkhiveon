import {
	type ActiveTokenOutcome,
	TOKEN_OUTCOME_MS,
} from "@/lib/vtt/token-outcomes";
import {
	feedbackDurationMs,
	signedVitalAmount,
	type VitalChange,
} from "@/lib/vtt/vital-feedback";
import {
	outcomeBadgeClass,
	outcomeChipClass,
	outcomeIconClass,
	outcomeMarks,
} from "./outcome-marks";

const SVG = "http://www.w3.org/2000/svg";
const arrival =
	"motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-90 motion-safe:slide-in-from-bottom-1 motion-safe:duration-150";

type Size = { width: number; height: number };

/** O que está em exibição sobre uma peça: um resultado, uma mudança de PV ou os dois. */
export type TokenResult = {
	outcome?: ActiveTokenOutcome;
	changes: readonly VitalChange[];
	expires: number;
};

function span(className: string, text?: string) {
	const element = document.createElement("span");
	element.className = className;
	if (text !== undefined) element.textContent = text;
	return element;
}

function toneOf(change: VitalChange) {
	if (change.temporary) return "text-cyan-300";
	return change.kind === "damage" ? "text-destructive" : "text-emerald-400";
}

/** Sem PV à vista na peça, vale o dano que a mesa confirmou no histórico. */
function confirmedDamage(
	{ outcome, changes }: Pick<TokenResult, "outcome" | "changes">,
	hasVitals: boolean,
) {
	const damage = outcome?.damage;
	if (changes.length || hasVitals || !damage) return changes;
	return [{ kind: "damage" as const, amount: -damage }];
}

export type TokenResultLabel = {
	element: HTMLDivElement;
	result: TokenResult;
	empty: boolean;
	takeWords: () => string[];
	measure: (host: HTMLElement) => { full: Size; compact: Size };
	/** `anchor` e `reach`: o centro da peça e quanto o rótulo subiu além dela. */
	place: (
		left: number,
		top: number,
		compact: boolean,
		anchor: number,
		reach: number,
	) => void;
};

type ResultNews = {
	outcome?: ActiveTokenOutcome;
	changes?: readonly VitalChange[];
};

/** Junta o que acabou de chegar ao que ainda está na tela para a mesma peça. */
export function mergeTokenResult(
	current: TokenResult | undefined,
	next: ResultNews,
	now: number,
): TokenResult {
	const live = current && current.expires > now ? current : undefined;
	return {
		outcome: next.outcome ?? live?.outcome,
		changes: next.changes ?? live?.changes ?? [],
		expires: Math.max(
			live?.expires ?? 0,
			next.outcome ? next.outcome.started + TOKEN_OUTCOME_MS : 0,
			next.changes ? now + feedbackDurationMs : 0,
		),
	};
}

/** Só a novidade: o que já foi dito não se repete quando o rótulo é refeito. */
function newsWords({ outcome, changes = [] }: ResultNews, hasVitals: boolean) {
	const words: string[] = [];
	if (outcome?.verdict && !outcome.quiet) {
		const { label, caption } = outcomeMarks[outcome.verdict];
		words.push(caption ? `${label} a ${caption.toLowerCase()}` : label);
	}
	const shown = confirmedDamage({ outcome, changes }, hasVitals);
	for (const change of shown)
		words.push(
			`${signedVitalAmount(change.amount)} PV${change.temporary ? " temporários" : ""}`,
		);
	if (outcome?.damage === 0) words.push("Sem dano");
	return words;
}

function plainChange(change: VitalChange, entrance: string) {
	const value = span(
		`flex flex-col items-center rounded-md border border-border/70 bg-background/95 px-2 py-1 text-base font-bold leading-5 shadow-lg ${entrance} ${toneOf(change)}`,
		signedVitalAmount(change.amount),
	);
	if (change.temporary)
		value.append(span("text-xs font-medium text-foreground", "PV temp."));
	return value;
}

function verdictChip(
	verdict: keyof typeof outcomeMarks,
	changes: readonly VitalChange[],
	unharmed: boolean,
	entrance: string,
) {
	const mark = outcomeMarks[verdict];
	const chip = span(
		`${outcomeChipClass} ${mark.edge} ${entrance} group-data-[compact]:gap-1 group-data-[compact]:p-0.5`,
	);
	const badge = span(`${outcomeBadgeClass} ${mark.badge}`);
	const icon = document.createElementNS(SVG, "svg");
	icon.setAttribute("viewBox", "0 0 24 24");
	icon.setAttribute("class", `size-4 ${outcomeIconClass}`);
	const path = document.createElementNS(SVG, "path");
	path.setAttribute("d", mark.icon);
	icon.append(path);
	badge.append(icon);
	chip.append(badge);

	const word = span(
		"flex flex-col leading-4 group-data-[compact]:hidden",
		mark.label,
	);
	if (mark.caption)
		word.append(
			span("text-xs font-medium leading-3 text-muted-foreground", mark.caption),
		);
	chip.append(word);
	for (const change of changes) {
		const amount = span(
			`border-l border-border pl-1.5 text-base font-bold group-data-[compact]:border-0 group-data-[compact]:pr-1.5 group-data-[compact]:pl-0 group-data-[compact]:text-sm group-data-[compact]:leading-5 ${toneOf(change)}`,
			signedVitalAmount(change.amount),
		);
		if (change.temporary)
			amount.append(span("ml-1 text-xs font-medium text-foreground", "temp."));
		chip.append(amount);
	}
	if (unharmed)
		chip.append(
			span(
				"border-l border-border pl-1.5 text-xs font-medium group-data-[compact]:hidden",
				"Sem dano",
			),
		);
	return chip;
}

/**
 * Rótulo em DOM usado pela planta e pela vista 3D. O texto tem sempre o mesmo
 * tamanho na tela, seja qual for o zoom do mapa.
 */
export function createTokenResultLabel(
	previous: TokenResultLabel | undefined,
	news: ResultNews,
	hasVitals: boolean,
	now: number,
): TokenResultLabel {
	const result = mergeTokenResult(previous?.result, news, now);
	previous?.element.remove();
	// Completar um rótulo que já está na tela não repete a entrada.
	const entrance = previous ? "" : arrival;
	let words: string[] = [
		...(previous?.takeWords() ?? []),
		...newsWords(news, hasVitals),
	];
	const element = document.createElement("div");
	element.className =
		"group absolute left-0 top-0 flex w-max select-none gap-1 tabular-nums";
	const changes = confirmedDamage(result, hasVitals);
	const verdict = result.outcome?.verdict;
	if (verdict) {
		element.dataset.outcome = verdict;
		element.append(
			verdictChip(verdict, changes, result.outcome?.damage === 0, entrance),
		);
	} else
		element.append(...changes.map((change) => plainChange(change, entrance)));
	const stem = span(
		"absolute top-full w-px bg-foreground/60 shadow-[0_0_2px_var(--background)]",
	);
	stem.hidden = true;
	element.append(stem);

	let sizes: { full: Size; compact: Size } | undefined;
	const read = (): Size => ({
		width: element.offsetWidth,
		height: element.offsetHeight,
	});
	return {
		element,
		result,
		/** Uma leitura só: depois de dito, não volta ao leitor de tela. */
		takeWords() {
			const pending = words;
			words = [];
			return pending;
		},
		empty: !verdict && !changes.length,
		/** Só o resultado encolhe: o número de PV já é curto. */
		measure(host) {
			if (!element.parentNode) host.append(element);
			if (!sizes) {
				element.removeAttribute("data-compact");
				const full = read();
				let compact = full;
				if (verdict) {
					element.setAttribute("data-compact", "");
					compact = read();
					element.removeAttribute("data-compact");
				}
				sizes = { full, compact };
			}
			return sizes;
		},
		place(left, top, compact, anchor, reach) {
			element.toggleAttribute("data-compact", compact);
			element.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
			// Empurrado para longe, o rótulo mostra de quem é com uma haste.
			const gap = Math.round(reach);
			stem.hidden = gap < 10;
			if (gap >= 10) {
				stem.style.height = `${gap}px`;
				stem.style.left = `${Math.round(anchor - left)}px`;
			}
		},
	};
}
