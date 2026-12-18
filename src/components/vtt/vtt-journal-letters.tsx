import { ChevronDown } from "lucide-react";
import { useDeferredValue, useEffect, useId, useMemo, useState } from "react";
import { EntityLinkChips } from "@/components/entity-links";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { readEntityLinks } from "@/lib/entity-links";
import {
	libraryCountLabel,
	normalizeForSearch,
} from "@/lib/library/library-search";
import {
	type CampaignLetter,
	watchCampaignLetters,
} from "@/lib/vtt/campaign-letters";

import { VTTLetter } from "./vtt-letter";

const date = new Intl.DateTimeFormat("pt-BR", {
	day: "numeric",
	month: "short",
	year: "numeric",
});

function JournalLetter({ letter }: { letter: CampaignLetter }) {
	const [expanded, setExpanded] = useState(false);
	const id = useId();
	return (
		<li className="min-w-0">
			<Button
				type="button"
				variant="ghost"
				size="touch"
				aria-expanded={expanded}
				aria-controls={expanded ? id : undefined}
				aria-label={letter.title}
				onClick={() => setExpanded(!expanded)}
				className="h-auto min-h-[44px] w-full justify-between gap-3 whitespace-normal py-3 text-left active:scale-[0.98] aria-expanded:bg-primary/10"
			>
				<span className="min-w-0 flex-1 space-y-1">
					{letter.shared_at && (
						<time
							className="block text-xs font-normal text-muted-foreground tabular-nums"
							dateTime={letter.shared_at}
						>
							{date.format(new Date(letter.shared_at))}
						</time>
					)}
					<span className="block text-base [overflow-wrap:anywhere]">
						{letter.title}
					</span>
					{!expanded && (
						<span className="line-clamp-1 text-sm font-normal text-muted-foreground [overflow-wrap:anywhere]">
							{letter.body.slice(0, 160)}
						</span>
					)}
				</span>
				<ChevronDown
					aria-hidden
					className="size-4 text-muted-foreground transition-transform duration-150 group-aria-expanded/button:rotate-180"
				/>
			</Button>
			{expanded && (
				<div className="min-w-0 space-y-3 py-3 [overflow-wrap:anywhere]">
					<VTTLetter id={id} title={letter.title} body={letter.body} />
					<EntityLinkChips
						links={readEntityLinks(letter.entity_links)}
						openInNewTab
						hideMissing
					/>
				</div>
			)}
		</li>
	);
}

export function JournalLetters({ campaignId }: { campaignId: string }) {
	const [attempt, setAttempt] = useState(0);
	return (
		<LetterList
			key={attempt}
			campaignId={campaignId}
			onRetry={() => setAttempt((value) => value + 1)}
		/>
	);
}

function LetterList({
	campaignId,
	onRetry,
}: {
	campaignId: string;
	onRetry: () => void;
}) {
	const [letters, setLetters] = useState<CampaignLetter[] | null>();
	const [query, setQuery] = useState("");
	const deferred = useDeferredValue(query);
	const searchId = useId();

	useEffect(() => {
		return watchCampaignLetters(campaignId, setLetters);
	}, [campaignId]);

	const visible = useMemo(() => {
		const term = normalizeForSearch(deferred);
		if (!term) return letters ?? [];
		return (
			letters?.filter(
				({ title, body }) =>
					normalizeForSearch(title).includes(term) ||
					normalizeForSearch(body).includes(term),
			) ?? []
		);
	}, [deferred, letters]);

	if (letters === undefined) return <output>Carregando cartas…</output>;
	if (letters === null)
		return (
			<div className="space-y-3">
				<p role="alert">Não foi possível carregar as cartas da mesa.</p>
				<Button
					type="button"
					variant="secondary"
					size="touch"
					onClick={onRetry}
				>
					Tentar novamente
				</Button>
			</div>
		);
	if (!letters.length)
		return (
			<section className="space-y-2 rounded-xl border border-dashed border-border/70 bg-card p-4">
				<h3 className="font-semibold">Nenhuma carta compartilhada</h3>
				<p className="leading-relaxed text-muted-foreground">
					Ao encontrar uma carta no mapa, escolha{" "}
					<strong className="font-medium text-foreground">
						Compartilhar com a mesa
					</strong>{" "}
					para que todos possam reler o texto aqui.
				</p>
			</section>
		);
	return (
		<section className="min-w-0 space-y-3">
			<div className="flex items-baseline justify-between gap-2">
				<label className="font-medium" htmlFor={searchId}>
					Cartas compartilhadas
				</label>
				<output className="shrink-0 text-xs text-muted-foreground tabular-nums">
					{libraryCountLabel(visible.length, letters.length, deferred)}
				</output>
			</div>
			<Input
				id={searchId}
				type="search"
				placeholder="Buscar no título ou no texto"
				value={query}
				onChange={(event) => setQuery(event.target.value)}
			/>
			{visible.length ? (
				<ul className="divide-y divide-border/70">
					{visible.map((letter) => (
						<JournalLetter letter={letter} key={letter.id} />
					))}
				</ul>
			) : (
				<div className="flex flex-wrap items-center justify-between gap-2">
					<p className="text-muted-foreground">Nenhuma carta encontrada.</p>
					<Button
						type="button"
						variant="secondary"
						size="touch"
						onClick={() => setQuery("")}
					>
						Limpar busca
					</Button>
				</div>
			)}
		</section>
	);
}
