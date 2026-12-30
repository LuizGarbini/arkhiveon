import { cn } from "@/lib/utils";
import type { TableFeedEntry } from "@/lib/vtt/roll-store";

export type FeedTab = "all" | "rolls" | "chat" | "notes";

type FeedKind = TableFeedEntry["kind"];

/** A aba mostra este tipo de linha? Notas não mostram o feed. */
export function feedTabShows(tab: FeedTab, kind: FeedKind): boolean {
	if (tab === "all") return true;
	if (tab === "rolls") return kind === "roll";
	if (tab === "chat") return kind !== "roll";
	return false;
}

/**
 * Mensagens e sussurros de outras pessoas que chegaram depois que a conversa
 * saiu de vista (aba Rolagens ou Notas). Com a conversa à vista, é zero.
 */
export function unreadChatCount(
	entries: readonly TableFeedEntry[],
	hiddenAt: string | null,
	userId: string | null,
	sceneId: string | null,
): number {
	if (!hiddenAt) return 0;
	return entries.filter(
		(entry) =>
			entry.kind !== "roll" &&
			entry.authorId !== userId &&
			entry.createdAt > hiddenAt &&
			(!entry.recipientIds || entry.recipientIds.some((id) => id === userId)) &&
			(!sceneId || entry.sceneId === sceneId || entry.sceneId === null),
	).length;
}

const TABS: readonly { id: FeedTab; label: string }[] = [
	{ id: "all", label: "Tudo" },
	{ id: "rolls", label: "Rolagens" },
	{ id: "chat", label: "Conversa" },
	{ id: "notes", label: "Notas" },
];

/** Filtros do painel da mesa: o mesmo feed por tipo, e as notas de cada um. */
export function FeedTabs({
	value,
	onChange,
	unread,
	isGM,
}: {
	value: FeedTab;
	onChange: (tab: FeedTab) => void;
	unread: number;
	isGM: boolean;
}) {
	return (
		<fieldset
			data-vtt-cede=""
			className="m-0 flex min-w-0 shrink-0 gap-1 border-0 border-b border-border/60 p-0"
		>
			<legend className="sr-only">Mostrar no painel</legend>
			{TABS.map((tab) => {
				const active = tab.id === value;
				const count = tab.id === "chat" ? unread : 0;
				return (
					<button
						key={tab.id}
						type="button"
						aria-pressed={active}
						aria-label={
							count > 0
								? `${tab.label}, ${count === 1 ? "1 nova" : `${count} novas`}`
								: tab.id === "notes"
									? isGM
										? "Notas do mestre"
										: "Minhas notas"
									: undefined
						}
						data-feed-tab={tab.id}
						onClick={() => onChange(tab.id)}
						className={cn(
							"-mb-px flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 border-b-2 px-2 text-[13px] font-semibold transition-colors duration-150 select-none focus-visible:rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
							active
								? "border-primary text-foreground"
								: "border-transparent text-muted-foreground [@media(hover:hover)]:hover:text-foreground",
						)}
					>
						<span className="truncate">{tab.label}</span>
						{count > 0 && (
							<span
								data-feed-unread=""
								className="shrink-0 rounded-full bg-primary/15 px-1.5 py-px text-[11px] font-semibold text-primary tabular-nums"
							>
								{count > 99 ? "99+" : count}
							</span>
						)}
					</button>
				);
			})}
		</fieldset>
	);
}
