import { Link } from "@tanstack/react-router";
import { CheckCircle2, FileText, Map as MapIcon } from "lucide-react";
import type { ReactNode } from "react";
import { CharacterPlayerSelect } from "@/components/character-player-select";
import { Button, buttonVariants } from "@/components/ui/button";
import type { CharacterCreateOutcome } from "@/lib/remote-store";
import type { SheetDraft } from "@/lib/sheet-draft";
import type { Character, MembershipRole } from "@/lib/store/types";
import { cn } from "@/lib/utils";
import { characterSheetOwnsHp } from "@/lib/vtt/character-hp";
import { WIZARD_STEPS } from "./types";

function NoticePanel({
	title,
	children,
	actions,
}: {
	title: string;
	children: ReactNode;
	actions: ReactNode;
}) {
	return (
		<section
			aria-label={title}
			className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm sm:p-8"
		>
			<h1 className="text-xl font-bold text-foreground [overflow-wrap:anywhere]">
				{title}
			</h1>
			<div className="mt-2 max-w-prose space-y-3 text-sm leading-relaxed text-muted-foreground">
				{children}
			</div>
			<div className="mt-6 flex flex-col gap-3 sm:flex-row">{actions}</div>
		</section>
	);
}

const ACTION = "min-h-[44px] gap-2 px-5";

/** Há um rascunho desta conta nesta campanha. */
export function WizardDraftPrompt({
	draft,
	alreadyCreated,
	onResume,
	onDiscard,
}: {
	draft: SheetDraft;
	/** A ficha do rascunho já existe: a confirmação é que não tinha chegado. */
	alreadyCreated: boolean;
	onResume: () => void;
	onDiscard: () => void;
}) {
	const name = draft.values.characterName?.trim() || "personagem sem nome";
	const step = WIZARD_STEPS.find((item) => item.id === draft.step)?.label;

	if (alreadyCreated) {
		return (
			<NoticePanel
				title={`A ficha de ${name} já foi criada`}
				actions={
					<>
						<Link
							to="/sheets/$characterId"
							params={{ characterId: draft.characterId }}
							onClick={onDiscard}
							className={cn(buttonVariants(), ACTION)}
						>
							<FileText className="h-4 w-4" />
							Abrir ficha
						</Link>
						<Button
							type="button"
							variant="outline"
							className={ACTION}
							onClick={onDiscard}
						>
							Criar outra ficha
						</Button>
					</>
				}
			>
				<p>
					A confirmação do último envio não chegou a este aparelho, mas a ficha
					está salva na campanha.
				</p>
			</NoticePanel>
		);
	}

	return (
		<NoticePanel
			title="Você tem uma ficha começada"
			actions={
				<>
					<Button type="button" className={ACTION} onClick={onResume}>
						Retomar rascunho
					</Button>
					<Button
						type="button"
						variant="outline"
						className={ACTION}
						onClick={onDiscard}
					>
						Descartar e começar outra
					</Button>
				</>
			}
		>
			<p>
				<strong className="text-foreground [overflow-wrap:anywhere]">
					{name}
				</strong>
				{step ? `, parado na etapa ${step}` : ""}. Guardado neste aparelho em{" "}
				{new Date(draft.savedAt).toLocaleString("pt-BR", {
					day: "2-digit",
					month: "2-digit",
					hour: "2-digit",
					minute: "2-digit",
				})}
				.
			</p>
		</NoticePanel>
	);
}

/** Ficha confirmada pelo servidor: próximos passos. */
export function WizardCreated({
	character,
	outcome,
	campaignId,
	role,
}: {
	character: Character;
	outcome: CharacterCreateOutcome;
	campaignId: string;
	role?: MembershipRole;
}) {
	return (
		<NoticePanel
			title={`${character.characterName} está na campanha`}
			actions={
				<>
					<Link
						to="/sheets/$characterId"
						params={{ characterId: character.id }}
						className={cn(buttonVariants(), ACTION)}
					>
						<FileText className="h-4 w-4" />
						Abrir ficha
					</Link>
					<Link
						to="/campaigns/$campaignId/vtt"
						params={{ campaignId }}
						search={{ ficha: character.id }}
						className={cn(buttonVariants({ variant: "outline" }), ACTION)}
					>
						<MapIcon className="h-4 w-4" />
						Levar para a mesa
					</Link>
				</>
			}
		>
			<output className="flex items-center gap-2 font-semibold text-foreground">
				<CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
				Ficha salva e confirmada.
			</output>
			{outcome === "kept" && (
				<p>
					Ela já tinha sido criada em um envio anterior e foi editada depois.
					Mantivemos a versão que está na campanha.
				</p>
			)}
			{role === "owner" ? (
				<>
					<CharacterPlayerSelect
						characterId={character.id}
						campaignId={campaignId}
						className="max-w-md"
					/>
					<p>
						Na mesa, a Biblioteca abre com este personagem no topo. Toque em
						Colocar para pôr no mapa. O token fica ligado a esta ficha
						{characterSheetOwnsHp(character)
							? ": os PV são os mesmos nos dois lugares."
							: "."}
					</p>
				</>
			) : (
				<p>
					Na mesa, a ficha aparece na Biblioteca, em Fichas. Quem põe o token no
					mapa é o mestre. Ele fica ligado a esta ficha.
				</p>
			)}
		</NoticePanel>
	);
}

/** A RLS de `characters` só aceita criação por mestre ou co-mestre. */
export function PlayerCannotCreateSheet() {
	return (
		<NoticePanel
			title="Peça sua ficha ao mestre"
			actions={
				<Link to="/characters" className={cn(buttonVariants(), ACTION)}>
					Ver personagens da campanha
				</Link>
			}
		>
			<p>
				Você está nesta campanha como jogador. Por enquanto, só o mestre e o
				co-mestre podem criar fichas aqui.
			</p>
			<p>
				Combine com o mestre o nome, a classe e o nível do personagem. Quando
				ele criar a ficha e compartilhar com você, ela aparece em Personagens.
			</p>
		</NoticePanel>
	);
}
