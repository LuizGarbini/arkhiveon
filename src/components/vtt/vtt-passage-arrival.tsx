import { useEffect, useId, useMemo, useState } from "react";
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
import { joinNames } from "@/lib/vtt/feed-line";
import {
	MAX_PASSAGE_PARTY,
	planPassageFormation,
} from "@/lib/vtt/passage-formation";
import { loadPassageLayout } from "@/lib/vtt/passage-layout";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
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

type FormationMarker = {
	id: string;
	name: string;
	point: WallPoint;
	width: number;
	height: number;
};

export function PassagePointPicker({
	image,
	label,
	point,
	formation,
	disabled,
	onPick,
}: {
	image: string;
	label: string;
	point?: WallPoint;
	formation?: readonly FormationMarker[];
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
				{formation?.map(({ id, name, point, width, height }) => (
					<span
						key={id}
						aria-hidden
						title={name}
						style={{
							left: `${point.x * 100}%`,
							top: `${point.y * 100}%`,
							width: `${width * 100}%`,
							height: `${height * 100}%`,
						}}
						className="pointer-events-none absolute -translate-1/2 rounded-full border border-primary-foreground bg-primary/70"
					/>
				))}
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

const NO_TOKENS: readonly string[] = [];
const MAP_CENTER: WallPoint = { x: 0.5, y: 0.5 };

export function VTTPassageArrival({
	sourceId,
	scene,
	busy,
	availableTokens,
	selectedTokenIds,
	groupTokenIds = NO_TOKENS,
	lockedNames = NO_TOKENS,
	onEdit,
	onRemove,
	onDecline,
	onConfirm,
}: {
	sourceId: string;
	scene?: VTTScene;
	busy: boolean;
	availableTokens: readonly Pick<VTTToken, "id" | "name" | "sizeCells">[];
	selectedTokenIds: readonly string[];
	/** Personagens do grupo: vão junto por padrão. */
	groupTokenIds?: readonly string[];
	/** Personagens do grupo que estão travados e ficam onde estão. */
	lockedNames?: readonly string[];
	onEdit: () => void;
	onRemove: () => void;
	/** Aberto por um pedido: responder vale mais que editar o mapa. */
	onDecline?: () => void;
	onConfirm: (point?: WallPoint, tokenIds?: readonly string[]) => void;
}) {
	const [lookup, setLookup] = useState<{
		sceneId: string;
		sourceId: string;
		entries: Entry[] | null;
	}>();
	const [arrival, setArrival] = useState<Arrival>("auto");
	const hasGroup = groupTokenIds.length > 0;
	const [carryChoice, setCarryParty] = useState<boolean>();
	const carryParty = carryChoice ?? hasGroup;
	const [showPartyPicker, setShowPartyPicker] = useState(false);
	const [pickedTokens, setPickedTokens] = useState<readonly string[]>();
	const selection =
		pickedTokens ?? (hasGroup ? groupTokenIds : selectedTokenIds);
	const party = useMemo(
		() => availableTokens.filter(({ id }) => selection.includes(id)),
		[availableTokens, selection],
	);
	const groupTooLarge = party.length > MAX_PASSAGE_PARTY;
	const carrying = carryParty && selection.length > 0;
	const groupChanged = carrying && party.length !== selection.length;
	const [destinationLayout, setDestinationLayout] = useState<{
		sceneId: string;
		data: Awaited<ReturnType<typeof loadPassageLayout>> | null;
	}>();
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

	const previewSceneId =
		carrying && !groupTooLarge && !groupChanged ? scene?.id : undefined;
	useEffect(() => {
		if (!previewSceneId) return;
		const controller = new AbortController();
		void loadPassageLayout(previewSceneId, controller.signal).then(
			(data) => {
				if (!controller.signal.aborted)
					setDestinationLayout({ sceneId: previewSceneId, data });
			},
			() => {
				if (!controller.signal.aborted)
					setDestinationLayout({ sceneId: previewSceneId, data: null });
			},
		);
		return () => controller.abort();
	}, [previewSceneId]);

	const entries =
		lookup?.sceneId === sceneId && lookup?.sourceId === sourceId
			? lookup.entries
			: undefined;
	const loading = Boolean(sceneId && entries === undefined);
	const ambiguous = (entries?.length ?? 0) > 1;
	const needsChoice = Boolean(sceneId && (ambiguous || entries === null));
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
	const chosenPoint =
		typeof arrival === "object"
			? arrival.point
			: arrival === "auto" && automatic
				? { x: automatic.x_ratio, y: automatic.y_ratio }
				: undefined;
	// Ninguém fica para trás por falta de uma entrada marcada no destino.
	const centered =
		carrying && !chosenPoint && !loading && !(arrival === "auto" && ambiguous);
	const point = centered ? MAP_CENTER : chosenPoint;
	const awaitingArrival =
		arrival === "auto" && (loading || (needsChoice && !centered));
	const layout =
		destinationLayout?.sceneId === previewSceneId
			? destinationLayout?.data
			: undefined;
	const arrivalX = point?.x;
	const arrivalY = point?.y;
	const formation = useMemo<FormationMarker[] | null | undefined>(() => {
		if (!scene || arrivalX === undefined || arrivalY === undefined || !layout)
			return undefined;
		const positions = planPassageFormation(
			scene,
			{ x: arrivalX, y: arrivalY },
			party,
			layout.occupants,
			layout.walls,
		);
		if (!positions) return null;
		const width = scene.width * scene.mapScale;
		const height = scene.height * scene.mapScale;
		return positions.flatMap(({ id, x, y }) => {
			const member = party.find((token) => token.id === id);
			if (!member) return [];
			const size =
				Math.max(10, scene.gridSize) * Math.max(0.25, member.sizeCells);
			return [
				{
					id,
					name: member.name,
					point: { x: x / width, y: y / height },
					width: size / width,
					height: size / height,
				},
			];
		});
	}, [arrivalX, arrivalY, layout, party, scene]);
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
							formation={formation ?? undefined}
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
						(chosenPoint || entries === null) &&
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
			{scene && (availableTokens.length > 0 || carrying) && (
				<div className="space-y-1">
					<div className="flex flex-wrap items-center justify-between gap-x-2">
						{hasGroup && (
							<p className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
								<span className="font-medium">Quem vai junto: </span>
								{carrying && party.length
									? joinNames(party.map(({ name }) => name))
									: "ninguém"}
							</p>
						)}
						{!hasGroup && (party.length > 0 || carrying) && (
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
									onCheckedChange={(value) => {
										setCarryParty(value === true);
										setPickedTokens(party.map(({ id }) => id));
										if (!value) setDestinationLayout(undefined);
									}}
								/>
								Levar tokens selecionados (
								{carrying ? selection.length : party.length})
							</label>
						)}
						<Button
							type="button"
							size="touch"
							variant="ghost"
							disabled={busy}
							aria-expanded={showPartyPicker}
							aria-controls={`${partyId}-picker`}
							onClick={() => setShowPartyPicker((open) => !open)}
						>
							{showPartyPicker
								? "Fechar seleção"
								: hasGroup
									? "Mudar quem vai"
									: "Escolher tokens"}
						</Button>
					</div>
					{showPartyPicker && (
						<fieldset
							id={`${partyId}-picker`}
							className="rounded-lg border border-border/70 px-3 pb-2"
						>
							<legend className="px-1 text-sm font-medium">
								Grupo que vai atravessar
							</legend>
							<div className="max-h-44 overflow-y-auto overscroll-contain">
								{availableTokens.map(({ id: tokenId, name }) => {
									const checked = selection.includes(tokenId);
									const field = `${partyId}-${tokenId}`;
									return (
										<label
											key={tokenId}
											htmlFor={field}
											className="flex min-h-11 cursor-pointer items-center gap-2 border-b border-border/50 text-sm last:border-0"
										>
											<Checkbox
												id={field}
												aria-labelledby={`${field}-name`}
												checked={checked}
												disabled={
													busy ||
													(!checked && party.length >= MAX_PASSAGE_PARTY)
												}
												onCheckedChange={(value) => {
													const next = party
														.map(({ id }) => id)
														.filter((id) => id !== tokenId);
													if (value === true) next.push(tokenId);
													setPickedTokens(next);
													setCarryParty(next.length > 0);
												}}
											/>
											<span
												id={`${field}-name`}
												className="min-w-0 break-words"
											>
												{name}
											</span>
										</label>
									);
								})}
							</div>
							<p className="text-xs text-muted-foreground">
								{party.length} de {MAX_PASSAGE_PARTY} tokens
							</p>
						</fieldset>
					)}
					{lockedNames.length > 0 && (
						<p className="text-xs text-muted-foreground">
							{joinNames(lockedNames)}{" "}
							{lockedNames.length === 1
								? "está com o token travado e fica nesta cena."
								: "estão com o token travado e ficam nesta cena."}
						</p>
					)}
					{carrying && (
						<div className="space-y-1 text-xs">
							{point &&
								layout === undefined &&
								!groupChanged &&
								!groupTooLarge && (
									<output className="text-muted-foreground">
										Calculando posições no destino…
									</output>
								)}
							{point && layout === null && (
								<p className="text-muted-foreground">
									O espaço será conferido ao confirmar a travessia.
								</p>
							)}
							{groupChanged ? (
								<p role="alert" className="text-destructive">
									O grupo mudou enquanto a passagem estava aberta. Revise os
									tokens antes de atravessar.
								</p>
							) : groupTooLarge ? (
								<p role="alert" className="text-destructive">
									Escolha até {MAX_PASSAGE_PARTY} tokens por passagem.
								</p>
							) : formation === null ? (
								<p role="alert" className="text-destructive">
									Não há espaço para o grupo neste ponto. Marque outra chegada.
								</p>
							) : (
								<p className="break-words text-muted-foreground">
									{centered
										? "Sem entrada escolhida, o grupo chega ao centro do mapa. Toque no mapa acima para mudar."
										: !point
											? loading
												? null
												: "Escolha por qual entrada o grupo chega."
											: hasGroup
												? null
												: party.map(({ name }) => name).join(", ")}
								</p>
							)}
						</div>
					)}
				</div>
			)}
			<div className="flex flex-wrap justify-end gap-2">
				{onDecline ? (
					<Button
						size="touch"
						variant="secondary"
						disabled={busy}
						onClick={onDecline}
					>
						Agora não
					</Button>
				) : (
					<>
						<Button
							size="touch"
							variant="ghost"
							disabled={busy}
							onClick={onRemove}
						>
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
					</>
				)}
				{hasGroup && carrying && (
					<Button
						size="touch"
						variant="outline"
						disabled={busy || !scene || (arrival === "auto" && loading)}
						onClick={() =>
							onConfirm(scene?.mapImageUrl ? chosenPoint : undefined)
						}
					>
						Só mudar a cena
					</Button>
				)}
				<Button
					size="touch"
					disabled={
						busy ||
						!scene ||
						awaitingArrival ||
						(carrying &&
							(!point || groupChanged || groupTooLarge || formation === null))
					}
					onClick={() =>
						onConfirm(
							scene?.mapImageUrl || carrying ? point : undefined,
							carrying && point ? party.map(({ id }) => id) : undefined,
						)
					}
				>
					{busy
						? "Abrindo…"
						: !carrying
							? hasGroup
								? "Só mudar a cena"
								: "Levar a mesa"
							: hasGroup
								? `Levar o grupo (${selection.length})`
								: `Levar a mesa e ${selection.length} ${selection.length === 1 ? "token" : "tokens"}`}
				</Button>
			</div>
		</div>
	);
}
