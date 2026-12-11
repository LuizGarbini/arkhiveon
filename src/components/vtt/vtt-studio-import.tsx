import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import {
	useMapUpload,
	type VTTMapImage,
} from "@/components/vtt/vtt-map-dropzone";
import { objectArt } from "@/components/vtt-v2/studio-assets";
import type { VTTLightSource } from "@/lib/vtt/light-zones";
import {
	readStudioDraft,
	removeStudioDraft,
	type StudioDraft,
	saveStudioDraft,
} from "@/lib/vtt/studio-draft";
import type { VTTScene } from "@/lib/vtt/types";
import type { VTTWall } from "@/lib/vtt/walls";

type LoadState =
	| { status: "loading" }
	| { status: "missing" }
	| { status: "ready"; draft: StudioDraft; preview: string };

export function VTTStudioImport({
	draftId,
	campaignId,
	onCreate,
	onClose,
}: {
	draftId: string;
	campaignId: string;
	onCreate: (
		scene: Partial<VTTScene>,
		walls: VTTWall[],
		lights: VTTLightSource[],
	) => Promise<void>;
	onClose: () => void;
}) {
	const fieldId = useId();
	const toast = useToast();
	const [state, setState] = useState<LoadState>({ status: "loading" });
	const [name, setName] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const uploaded = useRef<StudioDraft["uploaded"]>(undefined);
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
				uploaded.current = draft.uploaded;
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

	async function create(map: StudioDraft["uploaded"]) {
		if (state.status !== "ready" || !map) return;
		const { draft } = state;
		const sx = map.width / draft.width;
		const sy = map.height / draft.height;
		await onCreate(
			{
				id: draft.id,
				name: name.trim() || draft.name,
				mapImageUrl: map.url,
				...(draft.environment ? { studioEnvironment: draft.environment } : {}),
				...(draft.water?.length ? { studioWater: draft.water } : {}),
				...(draft.surfaceEffects?.length
					? { studioSurfaceEffects: draft.surfaceEffects }
					: {}),
				...(draft.furniture?.length
					? { studioFurniture: draft.furniture }
					: {}),
				width: map.width,
				height: map.height,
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
		);
		void removeStudioDraft(draftId).catch(() => {});
		toast.success({
			title: "Cena pronta",
			description: "Publique na mesa quando quiser exibi-la aos jogadores.",
		});
		onClose();
	}

	const upload = useMapUpload(
		campaignId,
		async ({ url, width, height }: VTTMapImage) => {
			if (state.status !== "ready") return;
			uploaded.current = { url, width, height };
			// Guardar a URL evita reenviar a imagem se a criação precisar ser repetida.
			await saveStudioDraft({
				...state.draft,
				uploaded: uploaded.current,
			}).catch(() => {});
			await create(uploaded.current);
		},
		{ defaultName: name },
	);

	async function submit(event: React.FormEvent) {
		event.preventDefault();
		if (state.status !== "ready" || !name.trim() || inFlight.current) return;
		inFlight.current = true;
		setBusy(true);
		setError(null);
		upload.clearError();
		try {
			if (uploaded.current) await create(uploaded.current);
			else await upload.upload(state.draft.file);
		} catch (failure) {
			setError(
				failure instanceof Error
					? failure.message
					: "Não foi possível criar a cena.",
			);
		} finally {
			inFlight.current = false;
			setBusy(false);
		}
	}

	const lightCount =
		state.status === "ready" ? (state.draft.lights?.length ?? 0) : 0;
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
						Criar cena do Map Studio
					</DialogTitle>
					<DialogDescription>
						A cena entra na campanha como rascunho. Você pode publicá-la quando
						for começar a sessão.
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
							{state.draft.furniture?.map(
								({ kind, point, size, angle }, index) => {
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
							/>
						</div>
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
								{busy ? "Criando cena…" : "Criar cena"}
							</Button>
						</div>
					</form>
				)}
			</DialogContent>
		</Dialog>
	);
}
