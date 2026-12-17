import type { FeedSnapshot, FeedStatus, TableFeedEntry } from "./roll-store";

type DamageFeed = Pick<FeedSnapshot, "entries" | "results" | "sessionId"> & {
	status: FeedStatus;
};

export type HistoryDamage = {
	id: string;
	label: string;
	amount: number;
};

export type HistoryDamageScope = {
	campaignId: string;
	sceneId: string;
};

function damageFromEntry(
	feed: DamageFeed,
	scope: HistoryDamageScope,
	entry: TableFeedEntry,
): HistoryDamage | null {
	const label = entry.label?.trim();
	if (
		entry.kind !== "roll" ||
		entry.isSecret ||
		entry.campaignId !== scope.campaignId ||
		entry.sceneId !== scope.sceneId ||
		entry.sessionId !== feed.sessionId ||
		!label ||
		!/ · dano$/iu.test(label)
	)
		return null;

	const result = feed.results[entry.id];
	if (
		result?.rollId !== entry.id ||
		result.attackDamage ||
		!Number.isInteger(result.total) ||
		result.total <= 0 ||
		result.total > 9999
	)
		return null;

	return { id: entry.id, label, amount: result.total };
}

export function recentHistoryDamage(
	feed: DamageFeed,
	scope: HistoryDamageScope,
): HistoryDamage[] {
	if (feed.status !== "ready" || !feed.sessionId) return [];
	return feed.entries
		.flatMap((entry) => {
			const damage = damageFromEntry(feed, scope, entry);
			const at = Date.parse(entry.createdAt);
			return damage && Number.isFinite(at) ? [{ damage, at }] : [];
		})
		.sort((a, b) => b.at - a.at)
		.slice(0, 5)
		.map(({ damage }) => damage);
}

export function historyDamageIsCurrent(
	feed: DamageFeed,
	scope: HistoryDamageScope,
	damage: HistoryDamage,
) {
	if (feed.status !== "ready" || !feed.sessionId) return false;
	const entry = feed.entries.find(({ id }) => id === damage.id);
	return Boolean(
		entry && damageFromEntry(feed, scope, entry)?.amount === damage.amount,
	);
}
