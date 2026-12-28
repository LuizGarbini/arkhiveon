import { ArrowLeft } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@/components/ui/dialog";
import { CAMPAIGN_PACKS } from "@/components/vtt/vtt-campaign-packs";
import { imageStorage } from "@/lib/image-storage";
import {
	type CampaignPack,
	type CampaignPackDraft,
	type CampaignPackScene,
	campaignPackNotes,
	createCampaignPack,
	newCampaignPackDraft,
} from "@/lib/vtt/campaign-pack-create";
import {
	MAP_MAX_DIMENSION,
	MAP_QUALITY,
	MAP_STORAGE_FOLDER,
} from "@/lib/vtt/map-upload";
import { saveImportedNote } from "@/lib/vtt/notes-sync";
import { readyTokenImage, readyTokenName } from "@/lib/vtt/ready-tokens";
import type { StudioDraftPlay } from "@/lib/vtt/studio-draft";
import type { VTTScene } from "@/lib/vtt/types";
import type { VTTWall } from "@/lib/vtt/walls";

type Progress = { done: number; total: number; current: string };

async function uploadPackMap(campaignId: string, scene: CampaignPackScene) {
	const response = await fetch(scene.image);
	if (!response.ok)
		throw new Error(`Não foi possível abrir o mapa de "${scene.name}".`);
	const blob = await response.blob();
	const extension = blob.type === "image/png" ? "png" : "webp";
	return imageStorage.upload(
		new File([blob], `${scene.id}.${extension}`, {
			type: blob.type || "image/webp",
		}),
		{
			folder: MAP_STORAGE_FOLDER,
			campaignId,
			maxDimension: MAP_MAX_DIMENSION,
			quality: MAP_QUALITY,
		},
	);
}

function packCastCount(pack: CampaignPack): number {
	return pack.scenes.reduce(
		(total, scene) => total + (scene.cast?.length ?? 0),
		0,
	);
}

function packFacts(pack: CampaignPack): string[] {
	return [
		`${pack.scenes.length} cenas`,
		pack.levels
			? `Níveis ${pack.levels[0]} a ${pack.levels[1]}`
			: "Qualquer nível",
		`${packCastCount(pack)} personagens`,
		...(pack.heroes ? [`${pack.heroes.tokens.length} heróis prontos`] : []),
	];
}

function Chip({ children }: { children: ReactNode }) {
	return (
		<span className="rounded-full border border-border/70 bg-background/60 px-2.5 py-1 text-xs text-muted-foreground">
			{children}
		</span>
	);
}

/** "Campanha pronta": cria de uma vez uma pasta com todas as cenas. */
export function VTTCampaignPackDialog({
	open,
	campaignId,
	isFirstScene,
	packs = CAMPAIGN_PACKS,
	uploadMap = uploadPackMap,
	saveNote = saveImportedNote,
	onClose,
	onCreateFolder,
	onCreateScene,
	onCreated,
}: {
	open: boolean;
	campaignId: string;
	/** A campanha ainda não tem cena: a primeira da lista entra em jogo. */
	isFirstScene: boolean;
	packs?: readonly CampaignPack[];
	uploadMap?: (campaignId: string, scene: CampaignPackScene) => Promise<string>;
	saveNote?: (
		campaignId: string,
		note: { id: string; title: string; body: string },
	) => Promise<unknown>;
	onClose: () => void;
	onCreateFolder: (input: { id: string; name: string }) => Promise<void>;
	onCreateScene: (
		scene: Partial<VTTScene>,
		walls: VTTWall[],
		play?: StudioDraftPlay,
	) => Promise<void>;
	/** Recebe o id da primeira cena criada, para a mesa abrir nela. */
	onCreated?: (firstSceneId: string) => void;
}) {
	const [packId, setPackId] = useState(packs.length === 1 ? packs[0].id : "");
	const pack = packs.find((item) => item.id === packId);
	const [progress, setProgress] = useState<Progress | null>(null);
	const [error, setError] = useState<string | null>(null);
	const drafts = useRef<Record<string, CampaignPackDraft>>({});
	const busy = progress !== null && error === null;

	function close() {
		if (busy) return;
		setProgress(null);
		setError(null);
		if (packs.length > 1) setPackId("");
		onClose();
	}

	async function create() {
		if (!pack || busy) return;
		drafts.current[pack.id] ??= newCampaignPackDraft(pack);
		const draft = drafts.current[pack.id];
		setError(null);
		setProgress({
			done: draft.done.length,
			total: pack.scenes.length,
			current: "",
		});
		try {
			await createCampaignPack(pack, draft, {
				campaignId,
				firstIsActive: isFirstScene,
				createFolder: onCreateFolder,
				uploadMap: (scene) => uploadMap(campaignId, scene),
				createScene: onCreateScene,
				saveNote: async (note) => {
					await saveNote(campaignId, note);
				},
				onProgress: (done, total, current) =>
					setProgress({ done, total, current }),
			});
			const first = draft.sceneIds[pack.scenes[0].id];
			delete drafts.current[pack.id];
			setProgress(null);
			onCreated?.(first);
			onClose();
		} catch (createError) {
			setError(
				createError instanceof Error
					? createError.message
					: "Não foi possível criar a campanha. Tente de novo.",
			);
		}
	}

	if (packs.length === 0) return null;
	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next) close();
			}}
		>
			<DialogContent
				closeButtonSize="icon-touch"
				className="vtt-dialog flex h-[min(90dvh,46rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl max-sm:h-[100dvh] max-sm:max-w-full max-sm:rounded-none"
			>
				<header className="shrink-0 border-b border-border px-5 pt-5 pb-4 pr-16 sm:px-7">
					<DialogTitle className="text-lg font-semibold">
						Campanha pronta
					</DialogTitle>
					<DialogDescription className="mt-1 text-sm text-muted-foreground">
						Escolha uma história. Ela chega com cenas, personagens e fichas do
						mestre, e você pode mudar ou apagar tudo depois.
					</DialogDescription>
				</header>

				{!pack ? (
					<div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7">
						<ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
							{packs.map((item) => {
								const facts = packFacts(item);
								return (
									<li key={item.id}>
										<button
											type="button"
											onClick={() => setPackId(item.id)}
											className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-border/70 bg-card-elevated text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary [@media(hover:hover)]:hover:border-primary/60"
										>
											<img
												src={item.cover ?? item.scenes[0]?.cover}
												alt=""
												loading="lazy"
												className="aspect-[4/3] w-full object-cover"
											/>
											<span className="flex flex-1 flex-col gap-2 p-4">
												<span className="text-base font-semibold">
													{item.name}
												</span>
												{item.tagline && (
													<span className="text-sm leading-snug text-muted-foreground">
														{item.tagline}
													</span>
												)}
												<span className="mt-auto flex flex-wrap gap-1.5 pt-1">
													{facts.map((fact) => (
														<Chip key={fact}>{fact}</Chip>
													))}
												</span>
											</span>
										</button>
									</li>
								);
							})}
						</ul>
					</div>
				) : (
					<div className="min-h-0 flex-1 overflow-y-auto">
						<div className="relative">
							<img
								src={pack.cover ?? pack.scenes[0]?.cover}
								alt=""
								className="h-40 w-full object-cover sm:h-52"
							/>
							<div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-transparent" />
							{packs.length > 1 && (
								<Button
									type="button"
									variant="secondary"
									className="absolute top-3 left-3 h-11 backdrop-blur-md"
									disabled={busy}
									onClick={() => {
										setPackId("");
										setError(null);
										setProgress(null);
									}}
								>
									<ArrowLeft aria-hidden className="size-4" />
									Todas as campanhas
								</Button>
							)}
							<div className="absolute right-5 bottom-3 left-5 sm:right-7 sm:left-7">
								<h3 className="text-xl font-semibold">{pack.name}</h3>
								{pack.tagline && (
									<p className="mt-0.5 text-sm text-muted-foreground">
										{pack.tagline}
									</p>
								)}
							</div>
						</div>
						<div className="px-5 py-4 sm:px-7">
							<ul className="flex flex-wrap gap-1.5">
								{packFacts(pack).map((fact) => (
									<li key={fact}>
										<Chip>{fact}</Chip>
									</li>
								))}
							</ul>
							<div className="mt-4 max-w-prose space-y-3 text-sm leading-relaxed text-muted-foreground">
								{(pack.synopsis ?? [pack.description]).map((paragraph) => (
									<p key={paragraph}>{paragraph}</p>
								))}
							</div>
							{pack.credit && (
								<p className="mt-3 text-xs text-muted-foreground">
									{pack.credit}
								</p>
							)}
							<h4 className="mt-5 text-sm font-medium">O que vem pronto</h4>
							<ul className="mt-2 grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
								<li>
									{pack.scenes.length} cenas com mapa, numa pasta, na ordem.
								</li>
								<li>
									{packCastCount(pack)} personagens já no mapa; os inimigos
									começam escondidos.
								</li>
								<li>
									{campaignPackNotes(pack).length} fichas nas Notas do mestre:
									guia, lugares e personagens.
								</li>
								<li>Uma frase de chegada para ler em cada cena.</li>
							</ul>
							{pack.heroes && (
								<div className="mt-4">
									<h4 className="text-sm font-medium">Heróis prontos</h4>
									<p className="text-xs text-muted-foreground">
										Entram na primeira cena, um para cada jogador.
									</p>
									<ul className="mt-2 flex flex-wrap gap-3">
										{pack.heroes.tokens.map((token) => (
											<li
												key={token}
												className="flex items-center gap-2 text-sm"
											>
												<img
													src={readyTokenImage(token)}
													alt=""
													className="size-9 rounded-full"
												/>
												{readyTokenName(token)}
											</li>
										))}
									</ul>
								</div>
							)}
							<ol className="mt-4 divide-y divide-border border-y border-border">
								{pack.scenes.map((scene, index) => (
									<li key={scene.id} className="flex items-center gap-3 py-2.5">
										<img
											src={scene.cover}
											alt=""
											loading="lazy"
											className="h-14 w-20 shrink-0 rounded-lg object-cover"
										/>
										<div className="min-w-0 flex-1">
											<p className="truncate text-sm font-medium">
												{scene.name}
											</p>
											<p className="text-xs leading-snug text-muted-foreground">
												{scene.beat}
											</p>
											{scene.cast && scene.cast.length > 0 && (
												<ul
													aria-label={`Quem está em ${scene.name}`}
													className="mt-1.5 flex flex-wrap gap-1"
												>
													{scene.cast.map((member, at) => (
														<li
															// biome-ignore lint/suspicious/noArrayIndexKey: lista fixa da campanha
															key={at}
														>
															<img
																src={readyTokenImage(member.token)}
																alt={
																	member.name ?? readyTokenName(member.token)
																}
																title={
																	member.name ?? readyTokenName(member.token)
																}
																loading="lazy"
																className="size-7 rounded-full"
															/>
														</li>
													))}
												</ul>
											)}
										</div>
										<span className="shrink-0 text-xs tabular-nums text-muted-foreground">
											{progress && index < progress.done
												? "Criada"
												: `${scene.columns} × ${scene.rows}`}
										</span>
									</li>
								))}
							</ol>
						</div>
					</div>
				)}

				{pack && (
					<footer className="flex shrink-0 flex-wrap items-center gap-3 border-t border-border px-5 py-3 sm:px-7">
						<div className="min-w-0 flex-1 text-sm" aria-live="polite">
							{error ? (
								<p role="alert" className="text-destructive">
									{progress
										? `${progress.done} de ${progress.total} cenas criadas. ${error}`
										: error}
								</p>
							) : progress ? (
								<p className="truncate text-muted-foreground">
									Criando {Math.min(progress.done + 1, progress.total)} de{" "}
									{progress.total}
									{progress.current ? `: ${progress.current}` : ""}…
								</p>
							) : (
								<p className="text-muted-foreground">
									Cria uma pasta "{pack.name}" com {pack.scenes.length} cenas e
									guarda as fichas nas suas notas.
								</p>
							)}
						</div>
						<Button
							type="button"
							variant="ghost"
							className="h-11"
							disabled={busy}
							onClick={close}
						>
							Cancelar
						</Button>
						<Button
							type="button"
							className="h-11"
							disabled={busy}
							onClick={() => void create()}
						>
							{busy
								? "Criando…"
								: error
									? "Tentar de novo"
									: "Criar esta campanha"}
						</Button>
					</footer>
				)}
			</DialogContent>
		</Dialog>
	);
}
