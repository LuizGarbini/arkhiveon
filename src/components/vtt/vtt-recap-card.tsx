import { BookOpen, HeartCrack, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { latestSession } from "@/lib/sessions";
import { useRPGStore } from "@/lib/store";
import { useCloseSession } from "@/lib/vtt/close-session-store";
import { useCombatStore } from "@/lib/vtt/combat-store";
import { stage } from "@/lib/vtt/stage";

/** Na mesma noite ninguém precisa do resumo do que acabou de jogar. */
const NEXT_VISIT_MS = 3 * 60 * 60 * 1000;
const seenKey = (campaignId: string) => `arkhiveon:recapitulacao:${campaignId}`;

function readSeen(campaignId: string) {
	try {
		return localStorage.getItem(seenKey(campaignId));
	} catch {
		return null;
	}
}

/** "Onde paramos", uma vez por crônica neste aparelho, na volta à mesa. */
export function VTTRecapCard({
	campaignId,
	isGM,
	onOpenJournal,
}: {
	campaignId: string;
	isGM: boolean;
	onOpenJournal: () => void;
}) {
	const [openedAt] = useState(() => Date.now());
	const [seen, setSeen] = useState(() => readSeen(campaignId));
	const sessions = useRPGStore((s) => s.sessions);
	const characters = useRPGStore((s) => s.characters);
	const ready = useRPGStore(
		(s) => s.activeCampaignId === campaignId && !s.isLoadingRemote,
	);
	const closing = useCloseSession((s) => s.campaignId !== null);
	// Na volta ao meio de uma luta, o resumo espera ela acabar.
	const fighting = useCombatStore((s) => s.round !== null);
	const { user } = useAuth();
	const userId = user?.id;
	const latest = useMemo(() => latestSession(sessions), [sessions]);
	const wounded = useMemo(
		() =>
			characters.filter(
				({ health, healthMax, createdBy }) =>
					healthMax > 0 &&
					health < healthMax &&
					(isGM || (userId && createdBy === userId)),
			),
		[characters, isGM, userId],
	);
	const story = latest?.cliffhanger?.trim() || latest?.summary?.trim();
	if (
		!ready ||
		closing ||
		fighting ||
		!latest ||
		!story ||
		latest.id === seen ||
		openedAt - latest.createdAt < NEXT_VISIT_MS
	)
		return null;

	const dismiss = () => {
		setSeen(latest.id);
		try {
			localStorage.setItem(seenKey(campaignId), latest.id);
		} catch {
			// Sem armazenamento, o cartão volta na próxima visita.
		}
	};

	return (
		<section
			aria-label="Onde paramos"
			{...stage("recap")}
			// O nome do lugar aparece primeiro, embaixo; um cartão grande de cada vez.
			className="[body:has([data-vtt-scene-arrival])_&]:invisible absolute z-30 max-w-[30rem] rounded-2xl border border-border/70 bg-card/95 p-4 shadow-xl backdrop-blur-md animate-in fade-in slide-in-from-top-2 motion-reduce:animate-none sm:p-5"
		>
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0">
					<p className="text-sm text-muted-foreground">Onde paramos</p>
					<h2 className="font-display text-lg leading-tight font-semibold [overflow-wrap:anywhere]">
						{latest.title || `Sessão ${latest.number}`}
					</h2>
				</div>
				<Button
					type="button"
					variant="ghost"
					size="icon-touch"
					className="-mt-2 -mr-2 shrink-0 text-muted-foreground"
					aria-label="Fechar onde paramos"
					onClick={dismiss}
				>
					<X className="size-4" />
				</Button>
			</div>
			<p className="mt-2 line-clamp-5 text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
				{story}
			</p>
			{wounded.length > 0 && (
				<p className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
					<HeartCrack
						className="mt-0.5 size-4 shrink-0 text-destructive"
						aria-hidden
					/>
					<span>
						Ainda com ferimentos:{" "}
						{wounded
							.map(
								({ characterName, health, healthMax }) =>
									`${characterName} (${health} de ${healthMax} PV)`,
							)
							.join(", ")}
					</span>
				</p>
			)}
			<Button
				type="button"
				size="touch"
				variant="outline"
				className="mt-4 w-full sm:w-auto"
				onClick={() => {
					dismiss();
					onOpenJournal();
				}}
			>
				<BookOpen className="size-4" />
				Ler no Diário
			</Button>
		</section>
	);
}
