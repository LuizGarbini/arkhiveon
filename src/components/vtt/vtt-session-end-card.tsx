import { BookOpen, FileText, TrendingUp, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { levelReachedByXp } from "@/core/rules/level-up";
import { useAuth } from "@/lib/auth";
import { latestSession } from "@/lib/sessions";
import { useActiveCampaignRole, useRPGStore } from "@/lib/store";
import { rewardsInChronicle } from "@/lib/vtt/session-draft";
import { useVTTStore } from "@/lib/vtt/vtt-store";

/** Depois disso a pessoa já está na próxima visita: vale "Onde paramos". */
const SAME_NIGHT_MS = 3 * 60 * 60 * 1000;
const seenKey = (campaignId: string) => `arkhiveon:fim-de-sessao:${campaignId}`;

function readSeen(campaignId: string) {
	try {
		return localStorage.getItem(seenKey(campaignId));
	} catch {
		return null;
	}
}

/** O mestre encerrou: quem jogou vê na hora o que a noite deixou na ficha. */
export function VTTSessionEndCard({
	campaignId,
	onOpenJournal,
}: {
	campaignId: string;
	onOpenJournal: () => void;
}) {
	const [openedAt] = useState(() => Date.now());
	const [seen, setSeen] = useState(() => readSeen(campaignId));
	const role = useActiveCampaignRole();
	const sessions = useRPGStore((s) => s.sessions);
	const characters = useRPGStore((s) => s.characters);
	const ready = useRPGStore(
		(s) => s.activeCampaignId === campaignId && !s.isLoadingRemote,
	);
	const { user } = useAuth();
	const userId = user?.id;
	const latest = useMemo(() => latestSession(sessions), [sessions]);
	const mine = useMemo(
		() => characters.filter(({ createdBy }) => userId && createdBy === userId),
		[characters, userId],
	);
	if (
		!ready ||
		role !== "viewer" ||
		!latest ||
		// Só o encerramento pela mesa liga a crônica a uma conversa.
		latest.feedSessionId === undefined ||
		latest.id === seen ||
		openedAt - latest.createdAt > SAME_NIGHT_MS
	)
		return null;

	const story = latest.cliffhanger?.trim() || latest.summary?.trim();
	const rewarded = mine.flatMap((character) => {
		const rewards = rewardsInChronicle(latest, character.characterName);
		const level = levelReachedByXp(character, Number(character.xp) || 0);
		return rewards.length ? [{ character, rewards, level }] : [];
	});
	const dismiss = () => {
		setSeen(latest.id);
		try {
			localStorage.setItem(seenKey(campaignId), latest.id);
		} catch {
			// Sem armazenamento, o cartão volta se a página for recarregada.
		}
	};

	return (
		<section
			aria-label="Fim da sessão"
			aria-live="polite"
			className="absolute top-[var(--vtt-stage-head)] right-3 left-[var(--vtt-stage-edge)] z-40 max-h-[calc(100dvh-var(--vtt-stage-head)-5rem)] overflow-y-auto overscroll-contain rounded-2xl border border-primary/30 bg-card/95 p-4 shadow-xl backdrop-blur-md animate-in fade-in slide-in-from-top-2 motion-reduce:animate-none sm:top-36 [@media(max-height:500px)]:sm:top-16 sm:right-auto sm:left-1/2 sm:w-[min(30rem,calc(100%-11rem))] sm:-translate-x-1/2 sm:p-5"
		>
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0">
					<p className="text-sm text-muted-foreground">
						Fim da sessão {latest.number}
					</p>
					<h2 className="font-display text-lg leading-tight font-semibold [overflow-wrap:anywhere]">
						{latest.title}
					</h2>
				</div>
				<Button
					type="button"
					variant="ghost"
					size="icon-touch"
					className="-mt-2 -mr-2 shrink-0 text-muted-foreground"
					aria-label="Fechar fim da sessão"
					onClick={dismiss}
				>
					<X className="size-4" />
				</Button>
			</div>
			{rewarded.map(({ character, rewards, level }) => (
				<div
					key={character.id}
					className="mt-3 rounded-xl border border-border/70 bg-card-elevated px-3.5 py-3"
				>
					<p className="text-sm text-muted-foreground">
						{character.characterName} recebeu
					</p>
					<p className="mt-0.5 font-semibold tabular-nums [overflow-wrap:anywhere]">
						{rewards.join(" · ")}
					</p>
					{level && (
						<p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-primary">
							<TrendingUp className="size-4 shrink-0" aria-hidden />
							Você já pode subir para o nível {level}
						</p>
					)}
				</div>
			))}
			{story && (
				<p className="mt-3 line-clamp-5 text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
					{story}
				</p>
			)}
			<div className="mt-4 flex flex-wrap gap-2">
				{rewarded.length > 0 && (
					<Button
						type="button"
						size="touch"
						className="flex-1 sm:flex-none"
						onClick={() => {
							dismiss();
							useVTTStore
								.getState()
								.setShowCharacterSheetId(rewarded[0].character.id);
						}}
					>
						<FileText className="size-4" aria-hidden />
						Abrir ficha
					</Button>
				)}
				<Button
					type="button"
					size="touch"
					variant="outline"
					className="flex-1 sm:flex-none"
					onClick={() => {
						dismiss();
						onOpenJournal();
					}}
				>
					<BookOpen className="size-4" aria-hidden />
					Ler no Diário
				</Button>
			</div>
		</section>
	);
}
