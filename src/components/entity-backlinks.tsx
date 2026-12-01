import { ChevronDown, Link2 } from "lucide-react";
import { useState } from "react";
import { useMentionRecords } from "@/lib/campaign-mentions";
import { ENTITY_KIND_LABELS } from "@/lib/entity-links";
import {
	getInlineMentions,
	type MentionKind,
	plainMentionText,
} from "@/lib/inline-mentions";
import type { EntityLink } from "@/lib/store/types";
import { getSupabase } from "@/lib/supabase";
import {
	type ReferencedCard,
	readReferencedCards,
} from "@/lib/vtt/card-mentions";

type Source = { label: string; path: string; type: string; excerpt?: string };
type MentionRecord = { id: string; entityLinks?: EntityLink[] };

function excerptOf(text: string, kind: MentionKind, id: string) {
	const match = getInlineMentions(text).find(
		(entry) => entry.kind === kind && entry.id === id,
	);
	if (!match) return undefined;
	const plain = plainMentionText(text);
	return `${match.from > 55 ? "…" : ""}${plain.slice(Math.max(0, match.from - 55), match.to + 70).trim()}${plain.length > match.to + 70 ? "…" : ""}`;
}

async function readCommentMentions(
	newsIds: string[],
	kind: MentionKind,
	id: string,
) {
	const client = getSupabase();
	if (!client || !newsIds.length || !/^[\w-]{1,128}$/.test(id)) return [];
	const marker = `[[${kind}:${id.replaceAll("_", "\\_")}|`;
	const { data } = await client
		.from("news_comments")
		.select("id,news_id,body")
		.in("news_id", newsIds)
		.like("body", `%${marker}%`)
		.limit(30);
	return data ?? [];
}

export function EntityBacklinks({
	kind,
	id,
}: {
	kind: MentionKind;
	id: string;
}) {
	const data = useMentionRecords();
	const [open, setOpen] = useState(false);
	const [remote, setRemote] = useState<{
		key: string;
		cards: ReferencedCard[];
		comments: Awaited<ReturnType<typeof readCommentMentions>>;
	}>();
	const key = `${data.userId}:${data.campaign?.id}:${kind}:${id}`;
	const sources = new Map<string, Source>();

	function include(
		source: Source,
		fields: (string | undefined | null)[],
		record?: MentionRecord,
	) {
		const excerpt = fields
			.map((text) => text && excerptOf(text, kind, id))
			.find(Boolean);
		const oldLink = record?.entityLinks?.some(
			(link) => link.entityKind === kind && link.entityId === id,
		);
		if (!excerpt && !oldLink) return;
		if (!sources.has(source.path))
			sources.set(source.path, { ...source, excerpt: excerpt || undefined });
	}

	function includeRecord(
		sourceKind: Exclude<MentionKind, "scene">,
		record: MentionRecord,
		fields: (string | undefined | null)[],
	) {
		if (kind === sourceKind && id === record.id) return;
		const target = data.targets.find(
			(entry) => entry.kind === sourceKind && entry.id === record.id,
		);
		if (!target) return;
		include(
			{
				label: target.name,
				path: target.path,
				type: ENTITY_KIND_LABELS[sourceKind],
			},
			fields,
			record,
		);
	}

	if (open && data.campaign && data.role) {
		for (const record of data.characters)
			includeRecord("character", record, [
				record.appearance,
				record.personalityTraits,
				record.ideals,
				record.bonds,
				record.flaws,
				record.notes,
			]);
		for (const record of data.npcs)
			includeRecord("npc", record, [
				record.description,
				record.appearance,
				record.mannerisms,
				record.motivations,
				record.relationships,
				record.stats,
			]);
		for (const record of data.locations)
			includeRecord("location", record, [
				record.description,
				record.history,
				record.hooks,
				record.keyFeatures,
			]);
		for (const record of data.items)
			includeRecord("item", record, [record.description, record.stats]);
		for (const record of data.lores)
			includeRecord("lore", record, [record.content, record.notes]);
		for (const record of data.factions)
			includeRecord("faction", record, [
				record.description,
				record.goals,
				record.perks,
				record.duties,
				record.contacts,
			]);
		for (const record of data.quests)
			includeRecord("quest", record, [record.description, record.notes]);
		for (const record of data.sessions)
			includeRecord("session", record, [
				record.summary,
				record.keyEvents,
				record.combatLog,
				record.loot,
				record.cliffhanger,
				record.npcsPresent,
				record.locationsVisited,
			]);
		for (const news of data.worldNews) {
			const path = `/news#news-${encodeURIComponent(news.id)}`;
			include({ label: news.title, type: "Mural", path }, [news.body]);
			const comments =
				remote?.key === key
					? remote.comments.filter((comment) => comment.news_id === news.id)
					: [];
			for (const comment of comments) {
				include(
					{
						label: news.title,
						type: "Comentário no mural",
						path: `/news#comment-${encodeURIComponent(news.id)}:${encodeURIComponent(comment.id)}`,
					},
					[comment.body],
				);
			}
		}
		for (const card of remote?.key === key ? remote.cards : []) {
			const path = `/campaigns/${encodeURIComponent(data.campaign.id)}/vtt?scene=${card.scene_id}&card=${card.card_id}`;
			include({ label: card.scene_name, type: "Carta do VTT", path }, [
				card.body,
			]);
		}
	}

	const entries = Array.from(sources.values());
	const campaignId = data.campaign?.id;
	if (!campaignId || !data.role) return null;

	async function load() {
		if (!campaignId) return;
		const [cards, comments] = await Promise.allSettled([
			readReferencedCards(campaignId, { kind, id }),
			readCommentMentions(
				data.worldNews.map((news) => news.id),
				kind,
				id,
			),
		]);
		setRemote({
			key,
			cards: cards.status === "fulfilled" ? cards.value : [],
			comments: comments.status === "fulfilled" ? comments.value : [],
		});
	}

	return (
		<details
			className="rounded-2xl border border-border/70 bg-card/90"
			onToggle={(event) => {
				const next = event.currentTarget.open;
				setOpen(next);
				if (next) void load();
			}}
		>
			<summary className="group flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-2xl px-4 text-sm font-semibold focus-visible:ring-2">
				<Link2 size={16} className="text-primary" />
				Citado em
				<ChevronDown size={16} className="ml-auto text-muted-foreground" />
			</summary>
			<div className="border-t border-border/70 px-4 py-2">
				{entries.length ? (
					<ul className="divide-y divide-border/60">
						{entries.map((entry) => (
							<li key={entry.path}>
								<a
									href={entry.path}
									className="block min-h-11 rounded py-2 focus-visible:ring-2"
								>
									<span className="block text-sm text-primary">
										{entry.label}
									</span>
									<span className="block break-words text-xs text-muted-foreground">
										{entry.type}
										{entry.excerpt && ` · ${entry.excerpt}`}
									</span>
								</a>
							</li>
						))}
					</ul>
				) : (
					<p className="py-2 text-sm text-muted-foreground" aria-live="polite">
						{remote?.key === key
							? "Nenhuma referência visível."
							: "Buscando referências…"}
					</p>
				)}
			</div>
		</details>
	);
}
