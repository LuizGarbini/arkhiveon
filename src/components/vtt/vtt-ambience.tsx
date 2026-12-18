import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Popover,
	PopoverContent,
	PopoverDescription,
	PopoverHeader,
	PopoverTitle,
	PopoverTrigger,
} from "@/components/ui/popover";
import { Select } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import {
	createAmbiencePlayer,
	readAmbiencePreset,
	VTT_AMBIENCES,
	type VTTAmbience,
} from "@/lib/vtt/ambience-audio";
import { useVTTCombatAudio } from "@/lib/vtt/combat-audio";
import { useVTTOpeningAudio } from "@/lib/vtt/opening-audio";
import type { VTTScene } from "@/lib/vtt/types";
import { VTTSpotifyJam } from "./vtt-spotify-jam";

type SceneSoundPatch = Pick<
	VTTScene,
	"ambiencePreset" | "combatAmbiencePreset"
>;
type SoundScene = Pick<VTTScene, "id" | "name" | "combatActive"> &
	SceneSoundPatch;

function SceneAmbienceForm({
	scene,
	save,
}: {
	scene: SoundScene;
	save: (patch: SceneSoundPatch) => Promise<boolean>;
}) {
	const id = useId();
	const [draft, setDraft] = useState<SceneSoundPatch>({});
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState(false);
	const request = useRef(false);
	const saved = scene.ambiencePreset ?? null;
	const savedCombat = scene.combatAmbiencePreset ?? null;
	const selected =
		draft.ambiencePreset === undefined ? saved : draft.ambiencePreset;
	const combat =
		draft.combatAmbiencePreset === undefined
			? savedCombat
			: draft.combatAmbiencePreset;
	const changed = selected !== saved || combat !== savedCombat;

	return (
		<form
			className="space-y-2 rounded-lg border border-border/70 p-2.5"
			onSubmit={async (event) => {
				event.preventDefault();
				if (request.current || !changed) return;
				request.current = true;
				setBusy(true);
				setError(false);
				try {
					const patch = {
						...(selected !== saved && { ambiencePreset: selected }),
						...(combat !== savedCombat && { combatAmbiencePreset: combat }),
					};
					if (await save(patch)) setDraft({});
					else setError(true);
				} catch {
					setError(true);
				} finally {
					request.current = false;
					setBusy(false);
				}
			}}
		>
			<div>
				<label htmlFor={id} className="text-sm font-medium">
					Som compartilhado
				</label>
				<p className="break-words text-xs text-muted-foreground">
					{scene.name}
				</p>
			</div>
			<div className="grid gap-2">
				<Select
					id={id}
					className="min-h-11 min-w-24 flex-1 text-base"
					value={selected ?? ""}
					disabled={busy}
					onChange={(event) => {
						const ambiencePreset = readAmbiencePreset(event.target.value);
						setDraft((current) => ({ ...current, ambiencePreset }));
						setError(false);
					}}
				>
					<option value="">Sem som</option>
					{VTT_AMBIENCES.map(({ id, label }) => (
						<option key={id} value={id}>
							{label}
						</option>
					))}
				</Select>
				<label htmlFor={`${id}-combat`} className="text-sm font-medium">
					Som durante o combate
				</label>
				<Select
					id={`${id}-combat`}
					className="min-h-11 w-full text-base"
					value={combat ?? ""}
					disabled={busy}
					onChange={(event) => {
						const combatAmbiencePreset = readAmbiencePreset(event.target.value);
						setDraft((current) => ({ ...current, combatAmbiencePreset }));
						setError(false);
					}}
				>
					<option value="">Manter o som da cena</option>
					{VTT_AMBIENCES.map(({ id, label }) => (
						<option key={id} value={id}>
							{label}
						</option>
					))}
				</Select>
				<Button
					className="justify-self-end"
					type="submit"
					size="touch"
					disabled={busy || !changed}
				>
					{busy ? "Salvando…" : "Salvar"}
				</Button>
			</div>
			{error && (
				<p role="alert" className="text-xs text-destructive">
					Não foi possível salvar o som da cena. Tente novamente.
				</p>
			)}
		</form>
	);
}

export function VTTAmbienceControl({
	campaignId,
	canEditJam = false,
	combatEffects = false,
	liveScene,
	editingScene,
	onSaveScene,
}: {
	campaignId?: string;
	canEditJam?: boolean;
	combatEffects?: boolean;
	liveScene?: SoundScene;
	editingScene?: SoundScene;
	onSaveScene?: (sceneId: string, patch: SceneSoundPatch) => Promise<boolean>;
}) {
	const combatAudio = useVTTCombatAudio((state) => state.enabled);
	const toggleCombatAudio = useVTTCombatAudio((state) => state.toggle);
	const openingAudio = useVTTOpeningAudio((state) => state.enabled);
	const toggleOpeningAudio = useVTTOpeningAudio((state) => state.toggle);
	const [source, setSource] = useState<"ambience" | "jam">("ambience");
	const [mode, setMode] = useState<VTTAmbience | "table" | null>(null);
	const combatPreset = liveScene?.combatActive
		? liveScene.combatAmbiencePreset
		: null;
	const tablePreset = combatPreset ?? liveScene?.ambiencePreset ?? null;
	const audible = mode === "table" ? tablePreset : mode;
	const [volume, setVolume] = useState(45);
	const hasAudio =
		(audible && volume > 0) || (combatEffects && (combatAudio || openingAudio));
	const [error, setError] = useState("");
	const player = useRef<ReturnType<typeof createAmbiencePlayer> | null>(null);
	const choice = useRef(0);
	useEffect(
		() => () => {
			choice.current++;
			player.current?.dispose();
			player.current = null;
		},
		[],
	);

	useEffect(() => {
		const audio = player.current;
		if (!audio || mode !== "table") return;
		if (tablePreset === null) {
			audio.stop();
			return;
		}
		let current = true;
		void audio.play(tablePreset).catch(() => {
			if (!current) return;
			audio.stop();
			setMode(null);
			setError("O navegador não iniciou o som. Toque para tentar de novo.");
		});
		return () => {
			current = false;
		};
	}, [mode, tablePreset]);

	async function choose(next: VTTAmbience | "table" | null) {
		const request = ++choice.current;
		setError("");
		if (next === null) {
			player.current?.stop();
			setMode(null);
			return;
		}
		try {
			player.current ??= createAmbiencePlayer(new AudioContext());
			const audio = player.current;
			audio.setVolume(volume);
			if (next === "table") {
				await audio.unlock();
				if (request === choice.current) setMode("table");
			} else {
				setMode(next);
				await audio.play(next);
			}
		} catch {
			if (choice.current !== request) return;
			player.current?.stop();
			setMode(null);
			setError("O navegador não iniciou o som. Toque para tentar de novo.");
		}
	}

	return (
		<Popover>
			<PopoverTrigger
				render={
					<Button
						type="button"
						variant={hasAudio ? "secondary" : "outline"}
						size="icon-touch"
						className="rounded-xl"
						aria-label="Som ambiente"
						title="Som ambiente"
					/>
				}
			>
				{hasAudio ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
			</PopoverTrigger>
			<PopoverContent
				align="end"
				sideOffset={8}
				className="w-80 max-w-[calc(100vw-1.5rem)] max-h-[min(75dvh,38rem)] overflow-y-auto overscroll-contain"
			>
				<PopoverHeader>
					<PopoverTitle>Som ambiente</PopoverTitle>
					<PopoverDescription>
						{source === "ambience"
							? "Escolha o que ouvir e ajuste seu volume."
							: "Trilha compartilhada pelo Spotify."}
					</PopoverDescription>
				</PopoverHeader>
				{campaignId && (
					<fieldset
						className="grid grid-cols-2 gap-1 rounded-lg bg-muted/40 p-1"
						aria-label="Fonte de áudio"
					>
						<Button
							type="button"
							size="touch"
							className="px-1 text-xs"
							variant={source === "ambience" ? "secondary" : "ghost"}
							aria-pressed={source === "ambience"}
							onClick={() => setSource("ambience")}
						>
							Ambiente
						</Button>
						<Button
							type="button"
							size="touch"
							className="px-1 text-xs"
							variant={source === "jam" ? "secondary" : "ghost"}
							aria-pressed={source === "jam"}
							onClick={() => setSource("jam")}
						>
							Spotify Jam
						</Button>
					</fieldset>
				)}
				{combatEffects && (
					<Button
						type="button"
						size="touch"
						variant={combatAudio ? "secondary" : "outline"}
						className="w-full justify-start"
						aria-pressed={combatAudio}
						onClick={toggleCombatAudio}
					>
						Efeitos do combate 3D
					</Button>
				)}
				{combatEffects && (
					<Button
						type="button"
						size="touch"
						variant={openingAudio ? "secondary" : "outline"}
						className="w-full justify-start"
						aria-pressed={openingAudio}
						onClick={toggleOpeningAudio}
					>
						Sons de portas e janelas
					</Button>
				)}
				{source === "jam" && campaignId ? (
					<VTTSpotifyJam
						key={campaignId}
						campaignId={campaignId}
						canEdit={canEditJam}
					/>
				) : (
					<>
						{(campaignId || liveScene) && (
							<Button
								type="button"
								size="touch"
								variant={mode === "table" ? "secondary" : "outline"}
								aria-pressed={mode === "table"}
								className="h-auto min-h-11 w-full flex-col items-start whitespace-normal gap-0 px-2.5 py-2 text-left"
								onClick={() => void choose("table")}
							>
								<span>Acompanhar som da mesa</span>
								<span className="text-xs font-normal text-muted-foreground">
									{combatPreset && "Em combate · "}
									{VTT_AMBIENCES.find(({ id }) => id === tablePreset)?.label ??
										"Nenhum som nesta cena"}
								</span>
							</Button>
						)}
						{canEditJam && editingScene && onSaveScene && (
							<SceneAmbienceForm
								key={editingScene.id}
								scene={editingScene}
								save={(patch) => onSaveScene(editingScene.id, patch)}
							/>
						)}
						<fieldset
							className="grid gap-1.5"
							aria-label="Som só no meu dispositivo"
						>
							{VTT_AMBIENCES.map(({ id, label, description }) => (
								<Button
									key={id}
									type="button"
									variant={mode === id ? "secondary" : "ghost"}
									size="touch"
									aria-pressed={mode === id}
									className="h-auto min-h-11 items-start justify-center whitespace-normal flex-col gap-0 px-2.5 py-2 text-left"
									onClick={() => void choose(id)}
								>
									<span>{label}</span>
									<span className="text-xs font-normal text-muted-foreground">
										{description}
									</span>
								</Button>
							))}
						</fieldset>
						<div className="border-t border-border/70 pt-2">
							<div className="flex items-center justify-between gap-2">
								<span className="text-sm font-medium">Volume</span>
								<output className="text-xs tabular-nums text-muted-foreground">
									{volume}%
								</output>
							</div>
							<Slider
								thumbLabel="Volume do som ambiente"
								value={volume}
								onValueChange={(level) => {
									setVolume(level);
									player.current?.setVolume(level);
								}}
							/>
							<Button
								type="button"
								variant="outline"
								size="touch"
								onClick={() => void choose(null)}
							>
								Desligar som ambiente
							</Button>
						</div>
						{error && (
							<p role="alert" className="text-sm text-destructive">
								{error}
							</p>
						)}
					</>
				)}
			</PopoverContent>
		</Popover>
	);
}
