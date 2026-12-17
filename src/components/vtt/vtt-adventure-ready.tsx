import {
	BookOpen,
	Check,
	ChevronRight,
	Eye,
	UserPlus,
	Users,
} from "lucide-react";
import { type ComponentType, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { useRPGStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { joinNames } from "@/lib/vtt/feed-line";
import { refreshFeedMembers } from "@/lib/vtt/feed-sync";
import { useRollStore } from "@/lib/vtt/roll-store";
import { stage } from "@/lib/vtt/stage";
import { useVTTStore } from "@/lib/vtt/vtt-store";

export type VTTImportedAdventure = {
	sceneId: string;
	sceneName: string;
	title?: string;
	guideSaved: boolean;
	guideId?: string;
	guideRead?: boolean;
	/** Quem já foi conferido na primeira cena. */
	castChecked?: boolean;
};

const storageKey = (campaignId: string) => `arkhiveon:pronto:${campaignId}`;

/** Quem prepara num dia e joga no outro encontra a lista no mesmo ponto. */
export function readImportedAdventure(
	campaignId: string,
): VTTImportedAdventure | null {
	try {
		const value: unknown = JSON.parse(
			localStorage.getItem(storageKey(campaignId)) ?? "null",
		);
		if (!value || typeof value !== "object") return null;
		const saved = value as Partial<VTTImportedAdventure>;
		return typeof saved.sceneId === "string" &&
			typeof saved.sceneName === "string"
			? {
					sceneId: saved.sceneId,
					sceneName: saved.sceneName,
					title: typeof saved.title === "string" ? saved.title : undefined,
					guideSaved: saved.guideSaved === true,
					guideId:
						typeof saved.guideId === "string" ? saved.guideId : undefined,
					guideRead: saved.guideRead === true,
					castChecked: saved.castChecked === true,
				}
			: null;
	} catch {
		return null;
	}
}

export function saveImportedAdventure(
	campaignId: string,
	adventure: VTTImportedAdventure | null,
) {
	try {
		if (adventure)
			localStorage.setItem(storageKey(campaignId), JSON.stringify(adventure));
		else localStorage.removeItem(storageKey(campaignId));
	} catch {
		// Sem armazenamento, a lista vale só até recarregar.
	}
}

type Step = {
	id: string;
	icon: ComponentType<{ className?: string }>;
	title: string;
	detail: string;
	done: boolean;
	onOpen: () => void;
};

export function VTTAdventureReady({
	adventure,
	startMinimized = false,
	onChange,
	onOpenGuide,
	onInvite,
	onOpenCharacters,
	onOpenCast,
	onPublish,
	onClose,
}: {
	adventure: VTTImportedAdventure;
	startMinimized?: boolean;
	onChange: (adventure: VTTImportedAdventure) => void;
	onOpenGuide: () => void;
	onInvite: () => void;
	onOpenCharacters: () => void;
	onOpenCast: () => void;
	onPublish: (sceneId: string) => Promise<void>;
	onClose: () => void;
}) {
	const [minimized, setMinimized] = useState(startMinimized);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const inFlight = useRef(false);
	const members = useRollStore((state) => state.members);
	const characters = useRPGStore((state) => state.characters);
	const tokens = useVTTStore((state) => state.tokens);
	// As peças na memória são só as da cena aberta.
	const onScene = useVTTStore(
		(state) => state.activeSceneId === adventure.sceneId,
	);

	const live = useVTTStore((state) =>
		state.scenes.some(
			({ id, isActive }) => id === adventure.sceneId && isActive,
		),
	);

	const removed = useVTTStore(
		(state) =>
			state.scenes.length > 0 &&
			!state.scenes.some(({ id }) => id === adventure.sceneId),
	);

	const steps = useMemo<Step[]>(() => {
		const players = new Set(
			members
				.filter(({ role }) => role !== "owner")
				.map(({ userId }) => userId),
		);
		const played = characters.filter(
			({ createdBy }) => createdBy && players.has(createdBy),
		);
		const withCharacter = new Set(played.map(({ createdBy }) => createdBy));
		const waiting = [...players].filter((id) => !withCharacter.has(id)).length;
		const board = tokens.filter(
			({ sceneId, layer }) => sceneId === adventure.sceneId && layer !== "map",
		);
		const heroes = board.filter(
			({ characterId, hasIndependentSheet, isHidden, layer }) =>
				characterId && !hasIndependentSheet && !isHidden && layer === "token",
		);
		const hidden = board.filter(
			({ isHidden, layer }) => isHidden || layer === "gm",
		).length;
		const others = board.length - heroes.length - hidden;
		// Quem tem jogador e ainda não tem peça na primeira cena.
		const missing = onScene
			? played.filter(
					({ id }) => !heroes.some(({ characterId }) => characterId === id),
				)
			: [];
		const handle =
			missing.length === 1 &&
			members.find(({ userId }) => userId === missing[0].createdBy)?.handle;
		return [
			...(adventure.guideSaved
				? [
						{
							id: "guide",
							icon: BookOpen,
							title: "Ler o começo do roteiro",
							detail: "Está nas suas Notas do mestre. Só você lê.",
							done: adventure.guideRead === true,
							onOpen: onOpenGuide,
						},
					]
				: []),
			{
				id: "players",
				icon: UserPlus,
				title: "Convidar os jogadores",
				detail: players.size
					? `${players.size} ${players.size === 1 ? "jogador" : "jogadores"} na campanha.`
					: "Ninguém entrou na campanha ainda.",
				done: players.size > 0,
				onOpen: onInvite,
			},
			{
				id: "characters",
				icon: Users,
				title: "Dar um personagem a cada jogador",
				detail: !players.size
					? "Depois do convite, escolha quem joga com cada ficha."
					: waiting
						? `${waiting} ${waiting === 1 ? "jogador ainda está" : "jogadores ainda estão"} sem personagem.`
						: `${joinNames(played.map(({ characterName }) => characterName))} já ${played.length === 1 ? "tem" : "têm"} quem jogue.`,
				done: players.size > 0 && waiting === 0,
				onOpen: onOpenCharacters,
			},
			{
				id: "cast",
				icon: Eye,
				title: `Conferir quem aparece em ${adventure.sceneName}`,
				detail: !onScene
					? "Toque para abrir a cena e ver quem está nela."
					: [
							missing.length > 0 &&
								`${missing.length === 1 ? "Falta" : "Faltam"} ${joinNames(missing.map(({ characterName }) => characterName))}${handle ? `, de ${handle}` : ""}`,
							heroes.length
								? `${joinNames(heroes.map(({ name }) => name))} em cena`
								: !missing.length && "O grupo ainda não está na cena",
							others > 0 && `${others} à vista`,
							hidden > 0 && `${hidden} ${hidden === 1 ? "oculto" : "ocultos"}`,
						]
							.filter(Boolean)
							.join(" · "),
				done:
					heroes.length > 0 &&
					!missing.length &&
					adventure.castChecked === true,
				// Em Fichas cada personagem tem o seu "Colocar".
				onOpen: missing.length ? onOpenCharacters : onOpenCast,
			},
		];
	}, [
		adventure,
		members,
		characters,
		tokens,
		onScene,
		onOpenGuide,
		onInvite,
		onOpenCharacters,
		onOpenCast,
	]);
	const done = steps.filter((step) => step.done).length;

	async function publish() {
		if (inFlight.current) return;
		inFlight.current = true;
		setBusy(true);
		setError(null);
		try {
			await onPublish(adventure.sceneId);
			if (done === steps.length) onClose();
			else setMinimized(true);
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: "Não foi possível publicar a cena. Tente novamente.",
			);
		} finally {
			inFlight.current = false;
			setBusy(false);
		}
	}

	// A cena foi excluída: não há mais o que preparar.
	if (removed) return null;

	if (minimized)
		return (
			<div
				{...stage("ready")}
				className="pointer-events-none absolute z-[29] flex w-fit"
			>
				<Button
					type="button"
					size="touch"
					variant="outline"
					className="pointer-events-auto gap-2 rounded-full bg-card-elevated/95 px-4 shadow-lg backdrop-blur-md"
					onClick={() => {
						// Alguém pode ter aceitado o convite desde a última leitura.
						const campaignId = useRPGStore.getState().activeCampaignId;
						if (campaignId) void refreshFeedMembers(campaignId);
						setMinimized(false);
					}}
				>
					Pronto para jogar
					<span className="text-muted-foreground tabular-nums">
						{done} de {steps.length}
					</span>
				</Button>
			</div>
		);

	function open(step: Step) {
		setMinimized(true);
		if (step.id === "guide") onChange({ ...adventure, guideRead: true });
		if (step.id === "cast") onChange({ ...adventure, castChecked: true });
		step.onOpen();
	}

	return (
		<Dialog
			open
			onOpenChange={(next) => {
				if (!next && !inFlight.current) setMinimized(true);
			}}
		>
			<DialogContent
				className="vtt-dialog max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain sm:max-w-lg"
				showCloseButton={!busy}
			>
				<DialogHeader>
					<DialogTitle className="font-display text-xl">
						Pronto para jogar
					</DialogTitle>
					<DialogDescription>
						{adventure.title
							? `${adventure.title} está na sua lista de cenas.`
							: "As cenas conectadas estão na sua lista."}{" "}
						Faça na ordem que quiser e volte a esta lista quando precisar.
					</DialogDescription>
				</DialogHeader>
				<ul className="divide-y divide-border/60">
					{steps.map((step) => (
						<li key={step.id}>
							<button
								type="button"
								disabled={busy}
								onClick={() => open(step)}
								className="group flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2.5 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-primary"
							>
								<span
									className={cn(
										"flex size-9 shrink-0 items-center justify-center rounded-full",
										step.done
											? "bg-primary text-primary-foreground"
											: "bg-muted text-muted-foreground",
									)}
								>
									{step.done ? (
										<Check className="size-4" aria-hidden />
									) : (
										<step.icon className="size-4" aria-hidden />
									)}
								</span>
								<span className="min-w-0 flex-1">
									<span className="block text-sm font-medium">
										{step.title}
										{step.done && <span className="sr-only"> (feito)</span>}
									</span>
									<span className="block text-sm text-muted-foreground [overflow-wrap:anywhere]">
										{step.detail}
									</span>
								</span>
								<ChevronRight
									className="size-4 shrink-0 text-muted-foreground"
									aria-hidden
								/>
							</button>
						</li>
					))}
				</ul>
				{error && (
					<p role="alert" className="text-sm text-destructive">
						{error}
					</p>
				)}
				<div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
					<Button
						type="button"
						size="touch"
						variant="ghost"
						disabled={busy}
						onClick={onClose}
					>
						Dispensar a lista
					</Button>
					<Button
						type="button"
						size="touch"
						disabled={busy}
						onClick={() => {
							if (!live) void publish();
							else if (done === steps.length) onClose();
							else setMinimized(true);
						}}
					>
						{busy
							? "Publicando…"
							: !live
								? "Publicar para jogadores"
								: done === steps.length
									? "Concluir"
									: "Voltar à mesa"}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
