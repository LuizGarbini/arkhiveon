import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
	SelectContent,
	SelectItem,
	SelectRoot,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { getSupabase } from "@/lib/supabase";
import type { VTTScene } from "@/lib/vtt/types";
import type { WallPoint } from "@/lib/vtt/walls";

const movement = {
	ArrowLeft: { x: -0.05, y: 0 },
	ArrowRight: { x: 0.05, y: 0 },
	ArrowUp: { x: 0, y: -0.05 },
	ArrowDown: { x: 0, y: 0.05 },
};

function unit(value: number) {
	return Math.max(0, Math.min(1, value));
}

export function PassagePointPicker({
	image,
	label,
	point,
	disabled,
	onPick,
}: {
	image: string;
	label: string;
	point?: WallPoint;
	disabled: boolean;
	onPick: (point: WallPoint) => void;
}) {
	return (
		<div className="flex justify-center">
			<button
				type="button"
				aria-label={label}
				aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
				onKeyDown={(event) => {
					const delta = movement[event.key as keyof typeof movement];
					if (!Object.hasOwn(movement, event.key) || !delta) return;
					event.preventDefault();
					onPick({
						x: unit((point?.x ?? 0.5) + delta.x),
						y: unit((point?.y ?? 0.5) + delta.y),
					});
				}}
				className="relative block min-h-11 min-w-11 max-w-full cursor-crosshair rounded-lg focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:cursor-default"
				disabled={disabled}
				onClick={(event) => {
					const rect = event.currentTarget.getBoundingClientRect();
					if (event.detail === 0 || rect.width <= 0 || rect.height <= 0) {
						onPick({ x: 0.5, y: 0.5 });
						return;
					}
					onPick({
						x: unit((event.clientX - rect.left) / rect.width),
						y: unit((event.clientY - rect.top) / rect.height),
					});
				}}
			>
				<img
					alt=""
					src={image}
					draggable={false}
					className="pointer-events-none block h-auto max-h-56 w-auto max-w-full rounded-lg"
				/>
				{point && (
					<span
						aria-hidden="true"
						style={{
							left: `${point.x * 100}%`,
							top: `${point.y * 100}%`,
						}}
						className="pointer-events-none absolute size-4 -translate-1/2 rounded-full border-2 border-primary-foreground bg-primary ring-2 ring-background/80"
					/>
				)}
			</button>
		</div>
	);
}

type Entry = {
	id: string;
	label: string;
	x_ratio: number;
	y_ratio: number;
};
type Arrival = "auto" | "overview" | { point: WallPoint; entryId?: string };
export type PassageActivate = (
	sceneId: string,
	arrival?: WallPoint,
	tokenIds?: readonly string[],
) => Promise<void>;

export function VTTPassageArrival({
	sourceId,
	scene,
	busy,
	party,
	onEdit,
	onRemove,
	onConfirm,
}: {
	sourceId: string;
	scene?: VTTScene;
	busy: boolean;
	party: readonly { id: string; name: string }[];
	onEdit: () => void;
	onRemove: () => void;
	onConfirm: (point?: WallPoint, tokenIds?: readonly string[]) => void;
}) {
	const [lookup, setLookup] = useState<{
		sceneId: string;
		sourceId: string;
		entries: Entry[] | null;
	}>();
	const [arrival, setArrival] = useState<Arrival>("auto");
	const [carryParty, setCarryParty] = useState(false);
	const id = useId();
	const partyId = useId();
	const sceneId = scene?.mapImageUrl ? scene.id : undefined;

	useEffect(() => {
		if (!sceneId) return;
		const controller = new AbortController();
		const confirmEntries = (entries: Entry[] | null) => {
			if (!controller.signal.aborted) setLookup({ sceneId, sourceId, entries });
		};
		const load = async () => {
			try {
				const client = getSupabase();
				if (!client) {
					confirmEntries(null);
					return;
				}
				const { data, error } = await client
					.from("vtt_scene_passages")
					.select("id, label, x_ratio, y_ratio")
					.eq("scene_id", sceneId)
					.eq("destination_scene_id", sourceId)
					.order("label")
					.abortSignal(controller.signal);
				confirmEntries(error ? null : data);
			} catch {
				confirmEntries(null);
			}
		};
		void load();
		return () => controller.abort();
	}, [sceneId, sourceId]);

	const entries =
		lookup?.sceneId === sceneId && lookup?.sourceId === sourceId
			? lookup.entries
			: undefined;
	const loading = Boolean(sceneId && entries === undefined);
	const ambiguous = (entries?.length ?? 0) > 1;
	const needsChoice = Boolean(sceneId && (ambiguous || entries === null));
	const awaitingArrival = arrival === "auto" && (loading || needsChoice);
	const authored = scene?.studioEntryPoint && {
		id: "studio-entry",
		label: "Chegada do mapa",
		x_ratio: scene.studioEntryPoint.x,
		y_ratio: scene.studioEntryPoint.y,
	};
	const choices = [...(entries ?? []), ...(authored ? [authored] : [])];
	const automatic =
		entries?.length === 1
			? entries[0]
			: entries?.length === 0
				? authored
				: undefined;
	const point =
		typeof arrival === "object"
			? arrival.point
			: arrival === "auto" && automatic
				? { x: automatic.x_ratio, y: automatic.y_ratio }
				: undefined;
	const selected =
		typeof arrival === "object"
			? (arrival.entryId ?? "map")
			: arrival === "auto"
				? (automatic?.id ?? (needsChoice || loading ? null : "overview"))
				: "overview";

	return (
		<div className="space-y-4">
			{scene && (
				<div className="space-y-3 rounded-xl border border-border/70 bg-background/40 p-3">
					<div className="space-y-1">
						<p className="text-sm font-medium">Chegada no mapa</p>
						<p className="text-sm text-muted-foreground">
							{scene.mapImageUrl
								? "Escolha uma entrada ou marque outro ponto no mapa."
								: "A próxima cena será aberta em visão geral."}
						</p>
					</div>
					{scene.mapImageUrl && (
						<PassagePointPicker
							image={scene.mapImageUrl}
							label="Marcar a chegada na prévia do mapa"
							disabled={busy}
							point={point}
							onPick={(next) => setArrival({ point: next })}
						/>
					)}
					{loading && (
						<output className="block text-sm text-muted-foreground">
							Buscando as entradas da cena…
						</output>
					)}
					{entries === null && (
						<p role="alert" className="text-sm text-muted-foreground">
							Não foi possível buscar as entradas. Marque a chegada no mapa ou
							use a visão geral.
						</p>
					)}
					{scene.mapImageUrl && choices.length > 0 && (
						<div className="space-y-2">
							<label className="text-sm font-medium" htmlFor={id}>
								Entrada marcada
							</label>
							<SelectRoot
								value={selected}
								disabled={busy}
								onValueChange={(value) => {
									const entry = choices.find(({ id }) => id === value);
									if (entry)
										setArrival({
											entryId: entry.id,
											point: { x: entry.x_ratio, y: entry.y_ratio },
										});
									else if (value === "overview") setArrival("overview");
								}}
							>
								<SelectTrigger id={id}>
									<SelectValue>
										{(value) =>
											value === null || value === undefined
												? "Escolha a chegada"
												: value === "map"
													? "Ponto no mapa"
													: (choices.find(({ id }) => id === value)?.label ??
														"Visão geral")
										}
									</SelectValue>
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="overview">Visão geral</SelectItem>
									{selected === "map" && (
										<SelectItem value="map">Ponto no mapa</SelectItem>
									)}
									{choices.map((entry) => (
										<SelectItem key={entry.id} value={entry.id}>
											{entry.label}
										</SelectItem>
									))}
								</SelectContent>
							</SelectRoot>
						</div>
					)}
					{scene.mapImageUrl &&
						(point || entries === null) &&
						choices.length === 0 && (
							<Button
								size="touch"
								variant="ghost"
								disabled={busy}
								onClick={() => setArrival("overview")}
							>
								Usar visão geral
							</Button>
						)}
				</div>
			)}
			{scene && party.length > 0 && (
				<div className="space-y-1">
					<label
						id={`${partyId}-label`}
						htmlFor={partyId}
						className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"
					>
						<Checkbox
							id={partyId}
							aria-labelledby={`${partyId}-label`}
							disabled={busy}
							checked={carryParty}
							onCheckedChange={(value) => setCarryParty(value === true)}
						/>
						Levar tokens selecionados ({party.length})
					</label>
					{carryParty && (
						<p className="break-words text-xs text-muted-foreground">
							{point
								? party.map(({ name }) => name).join(", ")
								: "Marque a chegada no mapa para posicionar os tokens."}
						</p>
					)}
				</div>
			)}
			<div className="flex flex-wrap justify-end gap-2">
				<Button size="touch" variant="ghost" disabled={busy} onClick={onRemove}>
					Remover
				</Button>
				<Button
					size="touch"
					variant="secondary"
					disabled={busy}
					onClick={onEdit}
				>
					Editar passagem
				</Button>
				<Button
					size="touch"
					disabled={busy || !scene || awaitingArrival || (carryParty && !point)}
					onClick={() =>
						onConfirm(
							scene?.mapImageUrl ? point : undefined,
							carryParty && point ? party.map(({ id }) => id) : undefined,
						)
					}
				>
					{busy
						? "Abrindo…"
						: carryParty && party.length > 0
							? `Levar a mesa e ${party.length} ${party.length === 1 ? "token" : "tokens"}`
							: "Levar a mesa"}
				</Button>
			</div>
		</div>
	);
}
