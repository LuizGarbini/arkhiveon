import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
	SelectContent,
	SelectItem,
	SelectRoot,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import {
	useMapUpload,
	type VTTMapImage,
} from "@/components/vtt/vtt-map-dropzone";
import { objectArt } from "@/components/vtt-v2/studio-assets";
import type { VTTLightSource } from "@/lib/vtt/light-zones";
import { SCENE_FOLDER_NAME_MAX } from "@/lib/vtt/scene-folders";
import {
	readStudioDraft,
	removeStudioDraft,
	type StudioDraft,
	type StudioDraftHero,
	type StudioDraftPassage,
	type StudioDraftPlay,
	type StudioSceneVisibility,
	saveStudioDraft,
} from "@/lib/vtt/studio-draft";
import { isStudioStructure } from "@/lib/vtt/studio-furniture";
import type { VTTScene } from "@/lib/vtt/types";
import { toLightLevel } from "@/lib/vtt/vision";
import type { VTTWall } from "@/lib/vtt/walls";
import type { VTTImportedAdventure } from "./vtt-adventure-ready";

const visibilityOptions: Array<{
	value: StudioSceneVisibility;
	label: string;
	description: string;
}> = [
	{
		value: "open",
		label: "Mapa visível",
		description: "Os jogadores veem o mapa inteiro ao entrar.",
	},
	{
		value: "manual",
		label: "Revelação manual",
		description:
			"A cena começa coberta. O mestre revela as áreas durante a sessão.",
	},
	{
		value: "exploration",
		label: "Exploração por visão",
		description:
			"A cena começa coberta. Os tokens revelam áreas conforme sua visão e as luzes do mapa.",
	},
];

function initialFog(
	draft: StudioDraft,
): Pick<VTTScene, "fogEnabled" | "fogExploration"> {
	return {
		fogEnabled:
			draft.initialVisibility !== undefined &&
			draft.initialVisibility !== "open",
		fogExploration: draft.initialVisibility !== "manual",
	};
}

type LoadState =
	| { status: "loading" }
	| { status: "missing" }
	| { status: "ready"; draft: StudioDraft; preview: string };

type CreateStudioScene = (
	scene: Partial<VTTScene>,
	walls: VTTWall[],
	lights: VTTLightSource[],
	play?: StudioDraftPlay,
) => Promise<void>;

export function VTTStudioImport({
	draftId,
	campaignId,
	onCreate,
	onCreateLinked,
	onCreateFolder,
	onLinkScenes,
	onSaveGuide,
	onCreateHeroes,
	onAdventureReady,
	onClose,
}: {
	draftId: string;
	campaignId: string;
	onCreate: CreateStudioScene;
	onCreateLinked?: CreateStudioScene;
	onCreateFolder: (folder: { id: string; name: string }) => Promise<void>;
	onLinkScenes?: (
		rootId: string,
		passages: StudioDraftPassage[],
	) => Promise<void>;
	onSaveGuide?: (guide: NonNullable<StudioDraft["guide"]>) => Promise<void>;
	/** Cria as fichas prontas. Repetir com os mesmos ids não duplica. */
	onCreateHeroes?: (heroes: StudioDraftHero[]) => Promise<void>;
	onAdventureReady?: (adventure: VTTImportedAdventure) => void;
	onClose: () => void;
}) {
	const fieldId = useId();
	const guideId = useId();
	const [includeGuide, setIncludeGuide] = useState(true);
	const heroesId = useId();
	const [includeHeroes, setIncludeHeroes] = useState(true);
	const toast = useToast();
	const [state, setState] = useState<LoadState>({ status: "loading" });
	const [name, setName] = useState("");
	const [adjusting, setAdjusting] = useState(false);
	const [busy, setBusy] = useState(false);
	const [progress, setProgress] = useState<string>();
	const [visibilityConfirmed, setVisibilityConfirmed] = useState(false);
	const [visibilityByScene, setVisibilityByScene] = useState<
		Partial<Record<string, StudioSceneVisibility>>
	>({});
	const [error, setError] = useState<string | null>(null);
	const prepared = useRef<StudioDraft>(undefined);
	const uploadingId = useRef<string>(undefined);
	const inFlight = useRef(false);

	useEffect(() => {
		let mounted = true;
		let url: string | undefined;
		void readStudioDraft(draftId, campaignId)
			.then((draft) => {
				if (!mounted) return;
				if (!draft) {
					setState({ status: "missing" });
					return;
				}
				url = URL.createObjectURL(draft.file);
				setName(draft.name);
				setVisibilityConfirmed(draft.visibilityConfirmed === true);
				setVisibilityByScene({});
				prepared.current = draft;
				setState({ status: "ready", draft, preview: url });
			})
			.catch(() => {
				if (mounted) setState({ status: "missing" });
			});
		return () => {
			mounted = false;
			if (url) URL.revokeObjectURL(url);
		};
	}, [draftId, campaignId]);

	async function create(
		draft: StudioDraft,
		sceneName: string,
		createScene: CreateStudioScene,
		folderId?: string,
	) {
		const map = draft.uploaded;
		if (!map) throw new Error("O mapa ainda não foi enviado.");
		const sx = map.width / draft.width;
		const sy = map.height / draft.height;
		await createScene(
			{
				id: draft.id,
				...(folderId && { folderId }),
				name: sceneName.trim() || draft.name,
				...(draft.initialVisibility !== undefined && initialFog(draft)),
				mapImageUrl: map.url,
				...(draft.entryPoint && { studioEntryPoint: draft.entryPoint }),
				...(draft.ambiencePreset && { ambiencePreset: draft.ambiencePreset }),
				...(draft.arrivalText && { arrivalText: draft.arrivalText }),
				...(draft.environment ? { studioEnvironment: draft.environment } : {}),
				...(draft.cryptFloor && { studioCryptFloor: draft.cryptFloor }),
				...(draft.water?.length ? { studioWater: draft.water } : {}),
				...(draft.surfaceEffects?.length
					? { studioSurfaceEffects: draft.surfaceEffects }
					: {}),
				...(draft.furniture?.length
					? { studioFurniture: draft.furniture }
					: {}),
				width: map.width,
				height: map.height,
				...(draft.ambientLight && {
					lightLevel: toLightLevel(draft.ambientLight),
				}),
				gridType: draft.grid.visible ? "square" : "none",
				gridSize: Math.max(10, Math.min(400, draft.grid.size * sx)),
				isActive: false,
			},
			draft.walls.map((wall) => ({
				...wall,
				x1: wall.x1 * sx,
				x2: wall.x2 * sx,
				y1: wall.y1 * sy,
				y2: wall.y2 * sy,
			})),
			(draft.lights ?? []).map((light) => ({
				...light,
				x: light.x * sx,
				y: light.y * sy,
				radius: light.radius * sx,
				...(light.mountAngle !== undefined && {
					mountAngle: Math.atan2(
						Math.sin(light.mountAngle) * sy,
						Math.cos(light.mountAngle) * sx,
					),
				}),
			})),
			...(draft.play ? ([draft.play] as const) : []),
		);
	}

	const upload = useMapUpload(
		campaignId,
		async ({ url, width, height }: VTTMapImage) => {
			const root = prepared.current;
			const id = uploadingId.current;
			if (!root || !id) return;
			const uploaded = { url, width, height };
			prepared.current =
				id === root.id
					? { ...root, uploaded }
					: {
							...root,
							linked: root.linked?.map((draft) =>
								draft.id === id ? { ...draft, uploaded } : draft,
							),
						};
			await saveStudioDraft(prepared.current).catch(() => {});
		},
		{
			defaultName:
				state.status === "ready" && state.draft.linked?.length
					? undefined
					: name,
		},
	);

	async function submit(event: React.FormEvent) {
		event.preventDefault();
		if (state.status !== "ready" || !name.trim() || inFlight.current) return;
		inFlight.current = true;
		setBusy(true);
		setError(null);
		upload.clearError();
		try {
			let root = prepared.current;
			if (!root) return;
			if (root.passages?.length && !onLinkScenes)
				throw new Error("A campanha não está pronta para receber passagens.");
			if (!root.visibilityConfirmed) {
				const applyVisibility = (draft: StudioDraft) => ({
					...draft,
					initialVisibility:
						visibilityByScene[draft.id] ?? draft.initialVisibility,
				});
				root = {
					...applyVisibility(root),
					linked: root.linked?.map(applyVisibility),
				};
				prepared.current = root;
			}
			const createScene = root.linked?.length
				? (onCreateLinked ?? onCreate)
				: onCreate;
			const destinations = root.linked ?? [];
			const scenes = root.adventure
				? [root, ...destinations]
				: [...destinations, root];
			// One folder per imported copy, with the same stable ID on every retry.
			const folder =
				root.adventure || destinations.length
					? {
							id: root.id,
							name:
								root.adventure ||
								root.name.trim().slice(0, SCENE_FOLDER_NAME_MAX) ||
								"Cenas do Map Studio",
						}
					: undefined;
			let folderReady = false;
			for (const [index, original] of scenes.entries()) {
				const sceneName = root.id === original.id ? name.trim() : original.name;
				if (destinations.length)
					setProgress(`Cena ${index + 1} de ${scenes.length} · ${sceneName}`);
				let draft = original;
				if (!draft.uploaded) {
					uploadingId.current = draft.id;
					await upload.upload(draft.file);
					const current = prepared.current;
					const ready =
						current?.id === draft.id
							? current
							: current?.linked?.find(({ id }) => id === draft.id);
					if (!ready?.uploaded) return;
					draft = ready;
				}
				const latest = prepared.current;
				if (latest && !latest.visibilityConfirmed) {
					const confirmed = { ...latest, visibilityConfirmed: true as const };
					await saveStudioDraft(confirmed);
					prepared.current = confirmed;
					setVisibilityConfirmed(true);
				}
				if (folder && !folderReady) {
					await onCreateFolder(folder);
					folderReady = true;
				}
				await create(draft, sceneName, createScene, folder?.id);
			}
			if (root.passages?.length) {
				setProgress("Gravando passagens…");
				await onLinkScenes?.(root.id, root.passages);
			}
			const guide = onSaveGuide && includeGuide ? root.guide : undefined;
			if (onSaveGuide && guide) {
				try {
					await onSaveGuide(guide);
				} catch (failure) {
					const message =
						failure instanceof Error
							? failure.message
							: "Não foi possível guardar o roteiro.";
					throw new Error(
						message +
							(message.endsWith(".") ? "" : ".") +
							" Tente de novo ou desmarque o roteiro para concluir.",
					);
				}
			}
			const heroes = onCreateHeroes && includeHeroes ? root.heroes : undefined;
			if (onCreateHeroes && heroes?.length) {
				setProgress("Criando os heróis prontos…");
				try {
					await onCreateHeroes(heroes);
				} catch (failure) {
					const message =
						failure instanceof Error
							? failure.message
							: "Não foi possível criar os heróis prontos.";
					throw new Error(
						message +
							(message.endsWith(".") ? "" : ".") +
							" Tente de novo ou desmarque os heróis para concluir.",
					);
				}
			}
			void removeStudioDraft(draftId).catch(() => {});
			if ((root.adventure || root.linked?.length) && onAdventureReady) {
				onAdventureReady({
					sceneId: root.id,
					sceneName: name.trim() || root.name,
					title: root.adventure,
					guideSaved: Boolean(guide),
					guideId: guide?.id,
				});
			} else {
				toast.success({
					title: root.adventure
						? "Aventura pronta na campanha"
						: root.linked?.length
							? "Cenas conectadas prontas"
							: "Cena pronta",
					description: guide
						? "Roteiro guardado nas Notas do mestre."
						: "Publique na mesa quando quiser exibir aos jogadores.",
				});
			}
			onClose();
		} catch (failure) {
			setError(
				failure instanceof Error
					? failure.message
					: "Não foi possível criar a cena.",
			);
		} finally {
			uploadingId.current = undefined;
			inFlight.current = false;
			setProgress(undefined);
			setBusy(false);
		}
	}

	const linked = state.status === "ready" ? state.draft.linked : undefined;
	const lightCount =
		state.status === "ready" ? (state.draft.lights?.length ?? 0) : 0;
	const adventure =
		state.status === "ready" ? state.draft.adventure : undefined;
	const play = state.status === "ready" ? state.draft.play : undefined;
	const cast = [play, ...(linked ?? []).map((draft) => draft.play)].flatMap(
		(scenePlay) => scenePlay?.enemies ?? [],
	);
	const visibleCount = cast.filter(({ visible }) => visible).length;
	const hiddenCount = cast.length - visibleCount;
	const clueCount =
		(play?.discoveries.length ?? 0) +
		(linked?.reduce(
			(total, draft) => total + (draft.play?.discoveries.length ?? 0),
			0,
		) ?? 0);
	const sceneSettings = state.status === "ready" && (
		<>
			<div className="space-y-1.5">
				<label htmlFor={fieldId} className="text-sm font-medium">
					Nome da cena
				</label>
				<Input
					id={fieldId}
					value={name}
					onChange={(event) => setName(event.target.value)}
					className="h-11 text-base"
					disabled={busy}
					maxLength={120}
					required
					// Campo obrigatório dentro da parte recolhida: abre para mostrar.
					onInvalid={() => setAdjusting(true)}
				/>
			</div>
			<fieldset className="grid gap-3 rounded-lg border border-border/70 bg-card px-3 py-2">
				<legend className="px-1 text-sm font-medium">
					Visibilidade ao publicar
				</legend>
				{[state.draft, ...(linked ?? [])].map((draft) => {
					const value =
						visibilityByScene[draft.id] ?? draft.initialVisibility ?? "open";
					const sceneName =
						draft.id === state.draft.id
							? name.trim() || draft.name
							: draft.name;
					return (
						<div key={draft.id} className="grid min-w-0 gap-1.5">
							{Boolean(linked?.length) && (
								<span className="truncate text-sm font-medium">
									{sceneName}
								</span>
							)}
							<SelectRoot<StudioSceneVisibility>
								items={visibilityOptions}
								value={value}
								disabled={busy || visibilityConfirmed}
								onValueChange={(next) => {
									if (next)
										setVisibilityByScene((current) => ({
											...current,
											[draft.id]: next,
										}));
								}}
							>
								<SelectTrigger
									aria-label={
										linked?.length
											? `Visibilidade de ${sceneName}`
											: "Visibilidade inicial"
									}
									aria-describedby={`${fieldId}-visibility`}
									className="min-h-11 w-full"
								>
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{visibilityOptions.map((option) => (
										<SelectItem key={option.value} value={option.value}>
											{option.label}
										</SelectItem>
									))}
								</SelectContent>
							</SelectRoot>
						</div>
					);
				})}
				<div
					id={`${fieldId}-visibility`}
					className="space-y-1 text-xs text-muted-foreground"
				>
					{visibilityOptions
						.filter(({ value }) =>
							[state.draft, ...(linked ?? [])].some(
								(draft) =>
									(visibilityByScene[draft.id] ??
										draft.initialVisibility ??
										"open") === value,
							),
						)
						.map(({ value, label, description }) => (
							<p key={value}>
								{Boolean(linked?.length) && (
									<span className="font-medium text-foreground">{label}: </span>
								)}
								{description}
							</p>
						))}
				</div>
				{visibilityConfirmed && (
					<p className="text-xs text-muted-foreground">
						A visibilidade foi guardada para retomar a importação. Você pode
						alterá-la nas configurações da cena.
					</p>
				)}
			</fieldset>
		</>
	);
	const message =
		error ?? (upload.state.status === "error" ? upload.state.message : null);
	return (
		<Dialog
			open
			onOpenChange={(next) => {
				if (!next && !busy) onClose();
			}}
		>
			<DialogContent
				className="vtt-dialog max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain sm:max-w-lg"
				showCloseButton={!busy}
			>
				<DialogHeader>
					<DialogTitle className="font-display text-xl">
						{adventure ??
							(linked?.length
								? "Criar cenas conectadas"
								: "Criar cena do Map Studio")}
					</DialogTitle>
					<DialogDescription>
						{adventure
							? "As cenas entram como rascunhos na pasta da aventura. Depois da importação, você escolhe quando exibir a cena inicial."
							: linked?.length
								? "As cenas entram como rascunhos na mesma pasta. As passagens serão criadas nos pontos marcados no Studio."
								: "A cena entra na campanha como rascunho. Você pode publicá-la quando for começar a sessão."}
					</DialogDescription>
				</DialogHeader>
				{state.status === "loading" && (
					<output className="text-muted-foreground">
						Carregando a planta…
					</output>
				)}
				{state.status === "missing" && (
					<div className="space-y-3">
						<p role="alert" className="text-muted-foreground">
							A planta não está disponível neste navegador. Abra o Map Studio
							pela mesa e tente novamente.
						</p>
						<Button
							type="button"
							variant="secondary"
							size="touch"
							onClick={onClose}
						>
							Voltar à mesa
						</Button>
					</div>
				)}
				{state.status === "ready" && (
					<form onSubmit={(event) => void submit(event)} className="space-y-4">
						<svg
							role="img"
							aria-label="Prévia da planta da cena"
							viewBox={`0 0 ${state.draft.width} ${state.draft.height}`}
							className="max-h-56 w-full rounded-xl border border-border/70 bg-background"
						>
							<image
								href={state.preview}
								width={state.draft.width}
								height={state.draft.height}
							/>
							{state.draft.entryPoint && (
								<circle
									cx={state.draft.entryPoint.x * state.draft.width}
									cy={state.draft.entryPoint.y * state.draft.height}
									r={Math.min(state.draft.width, state.draft.height) * 0.016}
									fill="var(--primary)"
									stroke="var(--background)"
									strokeWidth="2"
									vectorEffect="non-scaling-stroke"
								/>
							)}
							{state.draft.furniture?.map(
								({ kind, point, size, angle }, index) => {
									if (isStudioStructure(kind)) return null;
									const x = point.x * state.draft.width;
									const y = point.y * state.draft.height;
									const length = size * state.draft.width;
									return (
										<image
											// biome-ignore lint/suspicious/noArrayIndexKey: Os móveis fazem parte de uma prévia estática sem reordenação.
											key={index}
											href={objectArt(kind)}
											x={x - length / 2}
											y={y - length / 2}
											width={length}
											height={length}
											transform={`rotate(${angle} ${x} ${y})`}
										/>
									);
								},
							)}
						</svg>
						{!adventure && (
							<p className="text-xs text-muted-foreground">
								{state.draft.walls.filter(({ kind }) => kind !== "door").length}{" "}
								segmentos de parede ·{" "}
								{state.draft.walls.filter(({ kind }) => kind === "door").length}{" "}
								portas
								{lightCount > 0 &&
									` · ${lightCount} ${lightCount === 1 ? "fonte" : "fontes"} de luz`}
								{state.draft.grid.visible
									? " · Grade quadrada"
									: " · Grade livre"}
							</p>
						)}
						{adventure ? (
							<details
								open={adjusting}
								onToggle={(event) => setAdjusting(event.currentTarget.open)}
								className="group rounded-lg border border-border/70 bg-card px-3"
							>
								<summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-lg text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
									<span className="min-w-0 flex-1 py-2">
										<span className="block font-medium">Ajustar cenas</span>
										<span className="block text-muted-foreground">{`${1 + (linked?.length ?? 0)} ${linked?.length ? "cenas prontas" : "cena pronta"} para jogar. Mude o nome e a visibilidade se quiser.`}</span>
									</span>
									<ChevronDown
										className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
										aria-hidden
									/>
								</summary>
								<div className="space-y-4 pb-3">{sceneSettings}</div>
							</details>
						) : (
							sceneSettings
						)}
						{(cast.length > 0 || clueCount > 0) && (
							<section className="space-y-1 rounded-lg border border-border/70 bg-card px-3 py-2 text-sm">
								<h3 className="font-medium">
									{adventure ? "Conteúdo da aventura" : "Encontro incluído"}
								</h3>
								<p className="text-muted-foreground">
									{[
										visibleCount > 0 &&
											`${visibleCount} ${visibleCount === 1 ? "aliado à vista" : "aliados à vista"}`,
										hiddenCount > 0 &&
											`${hiddenCount} ${hiddenCount === 1 ? "inimigo oculto" : "inimigos ocultos"}`,
										clueCount > 0 &&
											`${clueCount} ${clueCount === 1 ? "pista privada" : "pistas privadas"}`,
									]
										.filter(Boolean)
										.join(" · ")}
								</p>
								{play?.enemies.some(({ combat }) => combat) && (
									<p className="text-muted-foreground">
										As fichas de combate ficam nos tokens.
									</p>
								)}
							</section>
						)}
						{onSaveGuide && state.draft.guide && (
							<label
								htmlFor={guideId}
								className="flex min-h-11 cursor-pointer select-none items-center gap-3 rounded-lg border border-border/70 bg-card px-3 py-2 text-sm"
							>
								<Checkbox
									id={guideId}
									aria-labelledby={`${guideId}-label`}
									disabled={busy}
									checked={includeGuide}
									onCheckedChange={(value) => setIncludeGuide(value === true)}
								/>
								<span>
									<span id={`${guideId}-label`} className="block font-medium">
										Guardar roteiro nas Notas do mestre
									</span>
									<span className="text-muted-foreground">
										Só você pode consultar e editar esta nota.
									</span>
								</span>
							</label>
						)}
						{onCreateHeroes && state.draft.heroes?.length ? (
							<label
								htmlFor={heroesId}
								className="flex min-h-11 cursor-pointer select-none items-center gap-3 rounded-lg border border-border/70 bg-card px-3 py-2 text-sm"
							>
								<Checkbox
									id={heroesId}
									aria-labelledby={`${heroesId}-label`}
									disabled={busy}
									checked={includeHeroes}
									onCheckedChange={(value) => setIncludeHeroes(value === true)}
								/>
								<span>
									<span id={`${heroesId}-label`} className="block font-medium">
										Criar {state.draft.heroes.length} heróis prontos
									</span>
									<span className="text-muted-foreground">
										{state.draft.heroes
											.map(({ sheet }) => sheet.characterName)
											.join(", ")}
										. Cada jogador escolhe um no painel da campanha.
									</span>
								</span>
							</label>
						) : null}
						{progress && (
							<output className="block text-sm text-muted-foreground tabular-nums">
								{progress}
							</output>
						)}
						{message && (
							<p role="alert" className="text-sm text-destructive">
								{message}
							</p>
						)}
						<div className="flex flex-wrap justify-end gap-2">
							<Button
								type="button"
								variant="ghost"
								size="touch"
								onClick={onClose}
								disabled={busy}
							>
								Cancelar
							</Button>
							<Button
								type="submit"
								size="touch"
								disabled={busy || !name.trim()}
							>
								{linked?.length
									? busy
										? "Criando cenas…"
										: "Criar cenas"
									: busy
										? "Criando cena…"
										: "Criar cena"}
							</Button>
						</div>
					</form>
				)}
			</DialogContent>
		</Dialog>
	);
}
