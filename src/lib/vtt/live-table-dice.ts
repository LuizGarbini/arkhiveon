import { studioDiceForTray } from "@/components/vtt-v2/studio-dice-model";
import { diceTotal, tryParseDiceFormula } from "./dice";
import { rollTotal } from "./feed-line";
import type {
	FeedSnapshot,
	FeedStatus,
	TableFeedEntry,
	TableRollResult,
} from "./roll-store";

type FeedState = Pick<FeedSnapshot, "entries" | "results" | "sessionId"> & {
	status: FeedStatus;
};

export type DiceAnimationScope = {
	campaignId: string;
	sceneId: string;
	isGM: boolean;
	viewerId?: string;
};
const MAX_LIVE_AGE_MS = 15_000;

function prepareAnimation(
	entry: TableFeedEntry,
	result: TableRollResult,
	viewerId?: string,
) {
	const { formula, rolls } = result.details;
	const parsed = tryParseDiceFormula(formula);
	if (!parsed || result.rollId !== entry.id || parsed.count !== rolls.length)
		return null;
	let index = 0;
	for (const { count, faces } of parsed.pools) {
		for (let die = 0; die < count; die++) {
			const face = rolls[index++];
			if (!Number.isInteger(face) || face < 1 || face > faces) return null;
		}
	}
	if (diceTotal(parsed, rolls) !== result.total) return null;
	const natural = result.total - parsed.modifier;
	const targetedCheck =
		parsed.pools.length === 1 &&
		parsed.faces === 20 &&
		(parsed.count === 1 || parsed.keep);
	const outcome =
		natural === 20
			? ("critical" as const)
			: natural === 1
				? ("miss" as const)
				: ("targeted" as const);
	const attackFeedback =
		targetedCheck &&
		result.attackCheck &&
		entry.sceneId &&
		!entry.isSecret &&
		(outcome !== "targeted" ||
			result.attackCheck.projectile ||
			entry.authorId !== viewerId)
			? { ...result.attackCheck, sceneId: entry.sceneId, outcome }
			: undefined;
	const tray = studioDiceForTray({ formula: parsed.formula, values: rolls });
	// A mesma jogada recebe a mesma semente em todos os navegadores.
	let seed = 2166136261;
	for (const character of entry.id)
		seed = Math.imul(seed ^ character.charCodeAt(0), 16777619);
	return {
		id: entry.id,
		// Em Ordem vale um dado só: a bandeja mostra o mesmo total do chat.
		total: rollTotal(result, entry.label) ?? result.total,
		...tray,
		formula: parsed.formula,
		seed: seed >>> 0,
		secret: entry.isSecret,
		...(attackFeedback && { attackFeedback }),
	};
}

export type LiveTableDice = NonNullable<ReturnType<typeof prepareAnimation>>;

/**
 * A linha do chat informa o escopo da jogada. As faces só são aceitas a
 * partir do resultado autorizado e podem chegar depois da linha.
 */
export function watchLiveTableDice(scope: DiceAnimationScope) {
	const observed = new Set<string>();
	let primed = false;
	return (feed: FeedState, now: number) => {
		if (feed.status !== "ready") return [];
		const opening = !primed;
		primed = true;
		const ready: LiveTableDice[] = [];
		for (const entry of feed.entries) {
			if (
				entry.kind !== "roll" ||
				entry.campaignId !== scope.campaignId ||
				(feed.sessionId !== null && entry.sessionId !== feed.sessionId) ||
				(entry.sceneId !== null && entry.sceneId !== scope.sceneId) ||
				(entry.isSecret && !scope.isGM) ||
				observed.has(entry.id)
			)
				continue;

			const result = feed.results[entry.id];
			const createdAt = Date.parse(entry.createdAt);
			const late =
				!Number.isFinite(createdAt) || now - createdAt > MAX_LIVE_AGE_MS;
			if (opening || entry.recovered || late) {
				observed.add(entry.id);
				continue;
			}
			if (!result?.details.rolls.length) continue;
			observed.add(entry.id);
			const animation = prepareAnimation(entry, result, scope.viewerId);
			if (animation) ready.push(animation);
		}
		return ready;
	};
}
