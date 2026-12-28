import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@/components/ui/dialog";
import { CAMPAIGN_PACKS } from "@/components/vtt/vtt-campaign-packs";
import { imageStorage } from "@/lib/image-storage";
import { cn } from "@/lib/utils";
import {
	type CampaignPack,
	type CampaignPackDraft,
	type CampaignPackScene,
	createCampaignPack,
	newCampaignPackDraft,
} from "@/lib/vtt/campaign-pack-create";
import {
	MAP_MAX_DIMENSION,
	MAP_QUALITY,
	MAP_STORAGE_FOLDER,
} from "@/lib/vtt/map-upload";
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

/** "Campanha pronta": cria de uma vez uma pasta com todas as cenas. */
export function VTTCampaignPackDialog({
	open,
	campaignId,
	isFirstScene,
	packs = CAMPAIGN_PACKS,
	uploadMap = uploadPackMap,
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
	const [packId, setPackId] = useState(packs[0]?.id ?? "");
	const pack = packs.find((item) => item.id === packId) ?? packs[0];
	const [progress, setProgress] = useState<Progress | null>(null);
	const [error, setError] = useState<string | null>(null);
	const drafts = useRef<Record<string, CampaignPackDraft>>({});
	const busy = progress !== null && error === null;

	function close() {
		if (busy) return;
		setProgress(null);
		setError(null);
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

	if (!pack) return null;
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
						Uma pasta com todas as cenas já montadas, na ordem da história. Você
						pode mudar ou apagar qualquer uma depois.
					</DialogDescription>
				</header>

				<div className="flex min-h-0 flex-1 flex-col md:flex-row">
					{packs.length > 1 && (
						<nav
							aria-label="Campanhas"
							className="flex shrink-0 gap-1 overflow-x-auto border-b border-border p-3 md:w-60 md:flex-col md:overflow-y-auto md:border-r md:border-b-0"
						>
							{packs.map((item) => (
								<button
									key={item.id}
									type="button"
									aria-pressed={item.id === pack.id}
									disabled={busy}
									onClick={() => {
										setPackId(item.id);
										setError(null);
										setProgress(null);
									}}
									className={cn(
										"min-h-11 shrink-0 rounded-xl px-3 py-2 text-left text-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary",
										item.id === pack.id
											? "bg-primary/15 text-foreground"
											: "text-muted-foreground [@media(hover:hover)]:hover:bg-accent",
									)}
								>
									<span className="block font-medium">{item.name}</span>
									<span className="block text-xs text-muted-foreground">
										{item.scenes.length} cenas
									</span>
								</button>
							))}
						</nav>
					)}

					<div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-7">
						<h3 className="text-base font-semibold">{pack.name}</h3>
						<p className="mt-1 max-w-prose text-sm leading-relaxed text-muted-foreground">
							{pack.description}
						</p>
						{pack.credit && (
							<p className="mt-2 text-xs text-muted-foreground">
								{pack.credit}
							</p>
						)}
						{pack.heroes && (
							<div className="mt-4">
								<h4 className="text-sm font-medium">Heróis prontos</h4>
								<p className="text-xs text-muted-foreground">
									Entram na primeira cena, um para cada jogador.
								</p>
								<ul className="mt-2 flex flex-wrap gap-3">
									{pack.heroes.tokens.map((token) => (
										<li key={token} className="flex items-center gap-2 text-sm">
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
										<p className="truncate text-sm font-medium">{scene.name}</p>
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
															alt={member.name ?? readyTokenName(member.token)}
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
								{pack.scenes.length} cenas vão para uma pasta nova chamada "
								{pack.name}".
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
								: `Criar as ${pack.scenes.length} cenas`}
					</Button>
				</footer>
			</DialogContent>
		</Dialog>
	);
}
