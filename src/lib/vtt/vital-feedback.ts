export const feedbackDurationMs = 1250;

export type TokenVitals = {
	current: number;
	max: number;
	temporary: number;
	fromSheet?: true;
	sheetId?: string;
};

export type VitalChange = {
	kind: "damage" | "heal" | "temporary";
	amount: number;
	temporary?: boolean;
};

export function sameVitalsSource(a: TokenVitals, b: TokenVitals) {
	return (
		a.max === b.max && a.fromSheet === b.fromSheet && a.sheetId === b.sheetId
	);
}

export function vitalChanges(
	previous: TokenVitals | undefined,
	next: TokenVitals | undefined,
): VitalChange[] {
	if (!previous || !next || !sameVitalsSource(previous, next)) return [];
	const health = next.current - previous.current;
	const temporary = next.temporary - previous.temporary;
	if (health < 0 && temporary < 0)
		return [{ kind: "damage", amount: health + temporary }];
	const changes: VitalChange[] = [];
	if (health !== 0)
		changes.push({ kind: health < 0 ? "damage" : "heal", amount: health });
	if (temporary !== 0)
		changes.push({
			kind: temporary < 0 ? "damage" : "temporary",
			amount: temporary,
			temporary: true,
		});
	return changes;
}

const numberFormat = new Intl.NumberFormat("pt-BR", {
	maximumFractionDigits: 2,
});
export function signedVitalAmount(amount: number) {
	return (amount > 0 ? "+" : "−") + numberFormat.format(Math.abs(amount));
}

type VitalLabel = { x: number; bottom: number; width: number; height: number };
const gap = 3;
const padding = 5;

// As duas câmeras entregam âncoras em pixels CSS. Perto da borda superior,
// procuramos a faixa livre mais próxima abaixo antes de sobrepor os números.
export function layoutVitalLabels<T extends VitalLabel>(
	labels: T[],
	width: number,
	height: number,
) {
	const placed: { left: number; right: number; top: number; bottom: number }[] =
		[];
	return labels
		.sort((a, b) => b.bottom - a.bottom || a.x - b.x)
		.map((label) => {
			const left = Math.max(
				padding,
				Math.min(width - label.width - padding, label.x - label.width / 2),
			);
			const right = left + label.width;
			const last = height - label.height - padding;
			const ideal = Math.max(
				padding,
				Math.min(last, label.bottom - label.height),
			);
			const neighbors = placed.filter(
				(box) => box.right + gap > left && box.left < right + gap,
			);
			let above = ideal;
			let below = ideal;
			// A lista fica ordenada por topo. Cada passagem só precisa avançar
			// até o limite da próxima faixa que cruza o marcador.
			for (const box of neighbors) {
				if (box.top >= below + label.height + gap) break;
				below = Math.max(below, box.bottom + gap);
			}
			for (let i = neighbors.length - 1; i >= 0; i--) {
				const box = neighbors[i];
				if (box.bottom + gap > above && box.top < above + label.height + gap)
					above = box.top - label.height - gap;
			}
			let top = ideal;
			if (above >= padding && (below > last || ideal - above <= below - ideal))
				top = above;
			else if (below <= last) top = below;
			const index = placed.findIndex((box) => box.top > top);
			placed.splice(index < 0 ? placed.length : index, 0, {
				left,
				right,
				top,
				bottom: top + label.height,
			});
			return { label, left, top };
		});
}

export type FlexibleLabel = {
	x: number;
	bottom: number;
	full: { width: number; height: number };
	compact: { width: number; height: number };
};

/**
 * Com o zoom distante, os alvos de uma área ficam mais perto uns dos outros que
 * a largura da palavra. Quem se sobrepõe, ou taparia a peça da fileira vizinha,
 * passa à forma curta. Os demais não mudam.
 */
export function fitVitalLabels<T extends FlexibleLabel>(labels: readonly T[]) {
	const crowded = new Set<T>();
	for (const [index, a] of labels.entries()) {
		for (const b of labels.slice(index + 1)) {
			if (
				Math.abs(a.x - b.x) < (a.full.width + b.full.width) / 2 + gap &&
				Math.abs(a.bottom - b.bottom) <
					Math.max(a.full.height, b.full.height) * 2.6
			) {
				crowded.add(a);
				crowded.add(b);
			}
		}
	}
	return labels.map((label) => {
		const compact =
			crowded.has(label) && label.compact.width < label.full.width;
		return {
			...label,
			...(compact ? label.compact : label.full),
			short: compact,
		};
	});
}
