import { MessagesSquare } from "lucide-react";
import { useState } from "react";
import { DetailSection } from "@/components/entity-detail";
import { Button } from "@/components/ui/button";
import { useRPGStore } from "@/lib/store";
import { getSupabase } from "@/lib/supabase";
import { mapFeedEntry, mapRollResult } from "@/lib/vtt/feed-sync";
import type { TableFeedEntry, TableRollResult } from "@/lib/vtt/roll-store";

const PAGE = 200;

type Loaded = {
	entries: TableFeedEntry[];
	results: Record<string, TableRollResult>;
	more: boolean;
};

async function loadPage(
	feedSessionId: string,
	offset: number,
): Promise<Loaded | null> {
	const client = getSupabase();
	if (!client) return null;
	const { data, error } = await client
		.from("vtt_rolls")
		.select("*")
		.eq("session_id", feedSessionId)
		.order("created_at")
		.order("id")
		.range(offset, offset + PAGE - 1);
	if (error) return null;
	const entries = data.flatMap((row) => mapFeedEntry(row) ?? []);
	const rolls = entries.filter(({ kind }) => kind === "roll");
	const { data: totals } = rolls.length
		? await client
				.from("vtt_roll_results")
				.select("*")
				.in(
					"roll_id",
					rolls.map(({ id }) => id),
				)
		: { data: [] };
	return {
		entries,
		results: Object.fromEntries(
			(totals ?? []).flatMap((row) => {
				const result = mapRollResult(row);
				return result ? [[result.rollId, result]] : [];
			}),
		),
		more: data.length === PAGE,
	};
}

/** A conversa e as rolagens da noite, guardadas quando o chat foi limpo. */
export function SessionTableChat({ feedSessionId }: { feedSessionId: string }) {
	const characters = useRPGStore((state) => state.characters);
	const [chat, setChat] = useState<Loaded | null>(null);
	const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");

	const load = async () => {
		setStatus("loading");
		const page = await loadPage(feedSessionId, chat?.entries.length ?? 0).catch(
			() => null,
		);
		if (!page) {
			setStatus("error");
			return;
		}
		setChat({
			entries: [...(chat?.entries ?? []), ...page.entries],
			results: { ...chat?.results, ...page.results },
			more: page.more,
		});
		setStatus("idle");
	};

	const authorOf = ({ characterId, authorId }: TableFeedEntry) =>
		characters.find(({ id }) => id === characterId)?.characterName ??
		characters.find(({ createdBy }) => createdBy === authorId)?.characterName ??
		"Mestre";

	return (
		<DetailSection eyebrow="Mesa virtual" title="Conversa da mesa">
			<div className="space-y-3">
				{!chat && (
					<p className="text-sm text-muted-foreground">
						Mensagens e rolagens desta sessão. Sussurros não aparecem aqui.
					</p>
				)}
				{chat?.entries.length === 0 && (
					<p className="text-sm text-muted-foreground">
						Ninguém escreveu nem rolou dados na mesa nesta sessão.
					</p>
				)}
				{chat && chat.entries.length > 0 && (
					<ol className="max-h-[28rem] space-y-2.5 overflow-y-auto overscroll-contain pr-2">
						{chat.entries.map((entry) => {
							const result = chat.results[entry.id];
							return (
								<li key={entry.id} className="text-sm leading-relaxed">
									<span className="font-medium">{authorOf(entry)}</span>{" "}
									<time
										dateTime={entry.createdAt}
										className="text-xs text-muted-foreground tabular-nums"
									>
										{new Date(entry.createdAt).toLocaleTimeString("pt-BR", {
											hour: "2-digit",
											minute: "2-digit",
										})}
									</time>
									<p className="text-muted-foreground [overflow-wrap:anywhere]">
										{entry.kind === "roll" ? (
											<>
												{result?.label ?? entry.label ?? "Rolagem"}
												{entry.isSecret && " (secreta)"}:{" "}
												{result?.details.formula ?? entry.formula ?? ""}{" "}
												{result && (
													<strong className="text-foreground tabular-nums">
														= {result.total}
													</strong>
												)}
											</>
										) : (
											entry.message
										)}
									</p>
								</li>
							);
						})}
					</ol>
				)}
				{status === "error" && (
					<p role="alert" className="text-sm text-destructive">
						Não foi possível carregar a conversa.
					</p>
				)}
				{(!chat || chat.more) && (
					<Button
						type="button"
						size="touch"
						variant="outline"
						disabled={status === "loading"}
						onClick={() => void load()}
					>
						<MessagesSquare className="size-4" />
						{status === "loading"
							? "Carregando…"
							: chat
								? "Carregar mais"
								: "Ver conversa"}
					</Button>
				)}
			</div>
		</DetailSection>
	);
}
