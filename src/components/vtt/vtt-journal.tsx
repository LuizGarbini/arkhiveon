import { Link } from "@tanstack/react-router";
import { ArrowUpRight, BookCheck, Flag } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { latestSession } from "@/lib/sessions";
import { useActiveCampaignRole, useRPGStore } from "@/lib/store";
import { useCloseSession } from "@/lib/vtt/close-session-store";
import { canViewScopedContent } from "@/lib/worldbuilding/visibility";
import { VTTCloseSession } from "./vtt-close-session";
import { JournalLetters } from "./vtt-journal-letters";
import { VTTRecapCard } from "./vtt-recap-card";
import { VTTSessionEndCard } from "./vtt-session-end-card";

function JournalSummary({
	campaignId,
	onCloseSession,
}: {
	campaignId: string;
	/** Só para quem conduz a mesa. */
	onCloseSession?: () => void;
}) {
	const sessions = useRPGStore((s) => s.sessions);
	const quests = useRPGStore((s) => s.quests);
	const campaigns = useRPGStore((s) => s.campaigns);
	const activeCampaignId = useRPGStore((s) => s.activeCampaignId);
	const campaign = campaigns.find((c) => c.id === campaignId);
	const latest = useMemo(
		() =>
			activeCampaignId === campaignId ? latestSession(sessions) : undefined,
		[sessions, activeCampaignId, campaignId],
	);
	const activeQuests = useMemo(
		() =>
			quests.filter(
				(q) =>
					q.status === "active" &&
					canViewScopedContent(q, campaign, campaign?.myRole, campaigns),
			),
		[quests, campaign, campaigns],
	);
	return (
		<>
			<section className="rounded-2xl border border-border/70 bg-card-elevated p-5">
				<p className="text-[10px] font-semibold uppercase tracking-widest text-primary">
					Onde paramos
				</p>
				<h3 className="mt-2 font-display text-lg font-bold">
					{latest?.title || "Sua próxima crônica começa aqui"}
				</h3>
				<p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
					{latest?.summary ||
						(onCloseSession
							? "Encerre a sessão ao fim do jogo: o resumo aparece aqui para todos."
							: "Quando o mestre encerrar uma sessão, o resumo aparece aqui.")}
				</p>
				{latest?.cliffhanger && (
					<p className="mt-4 border-l-2 border-primary pl-3 text-sm leading-relaxed">
						{latest.cliffhanger}
					</p>
				)}
				<Link
					to="/sessions"
					target="_blank"
					rel="noopener noreferrer"
					className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-primary focus-visible:ring-2"
				>
					Abrir sessões em outra aba
					<ArrowUpRight className="size-4" />
				</Link>
				{onCloseSession && (
					<Button
						type="button"
						size="touch"
						variant="outline"
						className="mt-1 w-full"
						onClick={onCloseSession}
					>
						<BookCheck className="size-4" />
						Encerrar a sessão de hoje
					</Button>
				)}
			</section>
			<section className="space-y-3">
				<h3 className="flex items-center gap-2 text-sm font-semibold">
					<Flag className="size-4 text-primary" />
					Missões em andamento{" "}
					<span className="ml-auto tabular-nums text-muted-foreground">
						{activeQuests.length}
					</span>
				</h3>
				{activeQuests.map((quest) => (
					<article
						key={quest.id}
						className="rounded-xl border border-border/70 p-4"
					>
						<h4 className="text-sm font-semibold">{quest.title}</h4>
						<p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
							{quest.description}
						</p>
						{quest.giverNpcName && (
							<p className="mt-2 text-xs text-primary">
								Contato: {quest.giverNpcName}
							</p>
						)}
					</article>
				))}
				{activeQuests.length === 0 && (
					<p className="rounded-xl border border-dashed border-border/70 p-4 text-sm text-muted-foreground">
						Nenhuma missão ativa nesta campanha.
					</p>
				)}
				<Link
					to="/quests"
					target="_blank"
					rel="noopener noreferrer"
					className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-primary focus-visible:ring-2"
				>
					Abrir missões em outra aba
					<ArrowUpRight className="size-4" />
				</Link>
			</section>
		</>
	);
}

export function VTTJournal({
	campaignId,
	open,
	onOpenChange,
	isGM,
}: {
	campaignId: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	isGM: boolean;
}) {
	const [letters, setShowLetters] = useState(false);
	const role = useActiveCampaignRole();
	const canClose = isGM && (role === "owner" || role === "editor");
	const openDiary = () => {
		setShowLetters(false);
		onOpenChange(true);
	};
	return (
		<>
			{!open && (
				<>
					<VTTRecapCard
						key={campaignId}
						campaignId={campaignId}
						isGM={isGM}
						onOpenJournal={openDiary}
					/>
					<VTTSessionEndCard
						key={`fim:${campaignId}`}
						campaignId={campaignId}
						onOpenJournal={openDiary}
					/>
				</>
			)}
			{canClose && <VTTCloseSession campaignId={campaignId} />}
			<Dialog open={open} onOpenChange={onOpenChange}>
				<DialogContent
					closeButtonSize="icon-touch"
					className="vtt-dialog max-h-[90dvh] grid-cols-[minmax(0,1fr)] gap-4 overflow-y-auto overscroll-contain p-4 sm:max-w-lg sm:p-6"
				>
					<DialogHeader className="pr-10">
						<DialogTitle className="font-display text-xl leading-tight">
							Diário da campanha
						</DialogTitle>
						<DialogDescription>
							{letters
								? "Releia as cartas da mesa mesmo depois de mudar de cena."
								: "Retome a história sem perder o lugar na mesa."}
						</DialogDescription>
					</DialogHeader>
					<fieldset className="grid min-w-0 grid-cols-2 gap-1 rounded-xl border border-border/70 bg-card p-1">
						<legend className="sr-only">Seção do Diário</legend>
						<Button
							type="button"
							size="touch"
							variant={letters ? "ghost" : "secondary"}
							aria-pressed={!letters}
							onClick={() => setShowLetters(false)}
						>
							Resumo
						</Button>
						<Button
							type="button"
							size="touch"
							variant={letters ? "secondary" : "ghost"}
							aria-pressed={letters}
							onClick={() => setShowLetters(true)}
						>
							Cartas
						</Button>
					</fieldset>
					{open &&
						(letters ? (
							<JournalLetters key={campaignId} campaignId={campaignId} />
						) : (
							<JournalSummary
								campaignId={campaignId}
								onCloseSession={
									canClose
										? () => {
												onOpenChange(false);
												void useCloseSession.getState().open(campaignId);
											}
										: undefined
								}
							/>
						))}
				</DialogContent>
			</Dialog>
		</>
	);
}
