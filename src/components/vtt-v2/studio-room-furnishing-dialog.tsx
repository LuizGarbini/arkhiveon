import { useId, useMemo, useState } from "react";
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
import { MapThumbnail } from "./map-canvas";
import { ASSETS } from "./studio-assets";
import { paintFloorInlays } from "./studio-floor-art";
import { type FloorChoice, studioFloorInlays } from "./studio-floor-inlays";
import {
	forgetRemovedFurnishings,
	removedFurnishings,
} from "./studio-furnishing-slots";
import { markLegacyEdits } from "./studio-legacy-edits";
import { hasStudioRockWalls, type StudioMap } from "./studio-model";
import {
	detectRoomFurnishing,
	type findStudioRoom,
	furnishStudioRoom,
	labelFurnishing,
	labelsForStudioRoom,
	nameStudioRoom,
	nextStudioRoomVariation,
	ROOM_FURNISHINGS,
	type RoomFurnishing,
	type RoomFurnishingDensity,
	rearrangeStudioRoom,
	roomFurnishingPreview,
	studioRoomFurnishings,
} from "./studio-room-furnishing";

const themes = Object.entries(ROOM_FURNISHINGS) as [
	RoomFurnishing,
	(typeof ROOM_FURNISHINGS)[RoomFurnishing],
][];
const densities = {
	essential: "Pouca",
	full: "Normal",
	rich: "Rica",
} satisfies Record<RoomFurnishingDensity, string>;

/** As funções de rocha ou de construção, com as próprias do lugar na frente. */
function themesFor(rock: boolean, current: RoomFurnishing) {
	const fits = ([key, { setting }]: (typeof themes)[number]) =>
		key === current ||
		!setting ||
		(setting === "cave" || setting === "forge") === rock;
	const special = (entry: (typeof themes)[number]) =>
		rock && entry[1].setting ? 0 : 1;
	return themes.filter(fits).sort((a, b) => special(a) - special(b));
}
const floorChoices = {
	auto: "Automático",
	none: "Sem mosaico",
	compass: "Rosa dos ventos",
	rose: "Rosácea",
	vigil: "Ampulheta",
	sun: "Sol dourado",
} satisfies Record<FloorChoice, string>;

function countLabel(count: number, one: string, many: string) {
	return count ? `${count} ${count === 1 ? one : many}` : "";
}

/** "Mesa, Baú e mais 2" */
function namesOf(items: readonly { name: string }[]) {
	const names = [...new Set(items.map(({ name }) => name))];
	const rest = names.length - 3;
	if (rest > 0) return `${names.slice(0, 3).join(", ")} e mais ${rest}`;
	return names.length > 1
		? `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`
		: (names[0] ?? "");
}

function FloorOption({ choice }: { choice: FloorChoice }) {
	return (
		<span className="flex min-w-0 items-center gap-2">
			{choice !== "auto" && choice !== "none" && (
				<canvas
					key={choice}
					width={64}
					height={64}
					className="size-7 shrink-0"
					ref={(canvas) => {
						const ctx = canvas?.getContext("2d");
						if (!ctx) return;
						ctx.clearRect(0, 0, 64, 64);
						paintFloorInlays(
							ctx,
							[{ col: 0, row: 0, radius: 0.5, motif: choice }],
							64,
							64,
						);
					}}
				/>
			)}
			<span className="truncate">{floorChoices[choice]}</span>
		</span>
	);
}

export function StudioRoomFurnishingDialog({
	map: saved,
	room,
	onClose,
	onApply,
}: {
	map: StudioMap;
	room: NonNullable<ReturnType<typeof findStudioRoom>>;
	onClose: () => void;
	onApply: (map: StudioMap, notice?: string) => void;
}) {
	const map = useMemo(() => markLegacyEdits(saved), [saved]);
	const themeId = useId();
	const formId = useId();
	const replaceId = useId();
	const restoreId = useId();
	const nameId = useId();
	const floorId = useId();
	const [replaceManual, setReplaceManual] = useState(false);
	const detected = useMemo(() => detectRoomFurnishing(map, room), [map, room]);
	const contents = useMemo(() => studioRoomFurnishings(map, room), [map, room]);
	const manualItems = [...contents.manual.props, ...contents.manual.effects];
	// O que a pessoa apagou continua fora, até ela pedir de volta.
	const [restoreRemoved, setRestoreRemoved] = useState(false);
	const removed = useMemo(
		() =>
			removedFurnishings(map, room).map(({ asset }) => ({
				name: ASSETS.find(({ id }) => id === asset)?.name ?? "Arandela",
			})),
		[map, room],
	);
	const source = useMemo(
		() => (restoreRemoved ? forgetRemovedFurnishings(map, room) : map),
		[map, room, restoreRemoved],
	);
	// Uma sala que já veio mobiliada abre como está. Só muda quando a pessoa pede.
	const furnishedRoom = detected.generated || removed.length > 0;
	const [view, setView] = useState<"current" | "complete" | "arrangement">(
		furnishedRoom ? "current" : "complete",
	);
	const [variation, setVariation] = useState(0);
	const [exhausted, setExhausted] = useState(false);
	const rearranging = view === "arrangement";
	const currentLabel = labelsForStudioRoom(map, room)[0];
	const currentName = currentLabel?.name;
	const [theme, setTheme] = useState<RoomFurnishing>(
		() =>
			labelFurnishing(currentLabel) ??
			themes.find(([, { label }]) => label === currentName)?.[0] ??
			detected.theme ??
			"crypt",
	);
	const [customName, setCustomName] = useState<string | undefined>(() => {
		// Rearrumar uma sala gerada sem nome não deve dar um nome a ela.
		if (!currentName) return furnishedRoom ? "" : undefined;
		return ROOM_FURNISHINGS[theme].label === currentName
			? undefined
			: currentName;
	});
	const options = themesFor(hasStudioRockWalls(map), theme);
	const roomName = customName ?? ROOM_FURNISHINGS[theme].label;
	const showFloor =
		map.finish?.style === "crypt" && !map.background && map.layers.ground;
	const initialChoice =
		currentLabel?.motif && Object.hasOwn(floorChoices, currentLabel.motif)
			? currentLabel.motif
			: "auto";
	const [choice, setChoice] = useState<FloorChoice>(initialChoice);
	const floorChanged = showFloor && initialChoice !== choice;
	const hasName = Boolean(roomName.trim());
	const manual = choice !== "auto" && choice !== "none";
	const renamed = nameStudioRoom(
		map,
		room,
		roomName,
		floorChanged && !currentLabel ? theme : undefined,
		choice,
	);
	const [seed, setSeed] = useState(1);
	const [density, setDensity] = useState<RoomFurnishingDensity>(
		detected.density,
	);
	const addition = useMemo(() => {
		const { props, effects } = furnishStudioRoom(
			source,
			room,
			theme,
			seed,
			density,
		);
		return {
			map: {
				...source,
				props: [...source.props, ...props],
				effects: [...source.effects, ...effects],
				layers: { ...source.layers, objects: true },
			},
			objects: props.length,
			lights: effects.length,
		};
	}, [source, room, theme, seed, density]);
	const arrangement = useMemo(() => {
		if (!rearranging) return null;
		const next = rearrangeStudioRoom(source, room, {
			theme,
			density,
			variation,
			replaceManual,
		});
		const before = new Set<unknown>([...source.props, ...source.effects]);
		return {
			map: next,
			objects: next.props.filter((item) => !before.has(item)).length,
			lights: next.effects.filter((item) => !before.has(item)).length,
		};
	}, [rearranging, source, room, theme, density, variation, replaceManual]);
	const draft = arrangement ?? addition;
	const shown = view === "current" ? map : draft.map;
	const furnished = useMemo(
		() => nameStudioRoom(shown, room, roomName, theme, choice),
		[shown, room, roomName, theme, choice],
	);

	function rearrange(
		options: {
			theme?: RoomFurnishing;
			density?: RoomFurnishingDensity;
			replaceManual?: boolean;
		} = {},
		from = source,
	) {
		const changed = Object.keys(options).length > 0 || from !== source;
		const next = nextStudioRoomVariation(
			from,
			room,
			{ theme, density, replaceManual, ...options },
			changed ? 0 : variation,
		);
		setExhausted(next === null);
		if (next !== null) {
			setVariation(next);
			setView("arrangement");
		} else if (changed) showCurrent();
	}

	function chooseDensity(next: RoomFurnishingDensity) {
		if (next === density) return;
		setDensity(next);
		if (furnishedRoom) rearrange({ density: next });
	}

	function showCurrent() {
		setView("current");
		setVariation(0);
	}
	const preview = useMemo(
		() => roomFurnishingPreview(furnished, room),
		[furnished, room],
	);
	const noSpace =
		showFloor &&
		manual &&
		hasName &&
		!studioFloorInlays(furnished).some(({ col, row }) =>
			room.inside.has(`${col},${row}`),
		);
	const invalidChoice = showFloor && floorChanged && (!hasName || noSpace);
	const canComplete = addition.objects + addition.lights > 0;
	const canFurnish = view !== "current" && draft.objects + draft.lights > 0;
	const canApply = canFurnish && !invalidChoice;
	const saveDetails = renamed !== map;
	const keptCount = replaceManual ? 0 : manualItems.length;
	const summary = [
		countLabel(
			draft.objects,
			furnishedRoom ? "móvel novo" : "móvel",
			furnishedRoom ? "móveis novos" : "móveis",
		),
		countLabel(draft.lights, "arandela", "arandelas"),
		rearranging
			? countLabel(keptCount, "peça sua mantida", "peças suas mantidas")
			: "",
	]
		.filter(Boolean)
		.join(" · ");
	const caption = exhausted
		? "Não há outra arrumação que caiba nesta sala."
		: view === "current"
			? "Como a sala está agora"
			: canFurnish
				? summary
				: "Sem espaço para os móveis desta variação.";

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
		>
			<DialogContent
				closeButtonSize="icon-touch"
				className="max-h-[calc(100dvh-1.5rem)] grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 sm:max-w-lg md:max-w-[min(56rem,calc(100vw-2rem))]"
			>
				<DialogHeader className="gap-1 px-4 pt-5 pr-16 pb-3 sm:px-6 sm:pr-16">
					<DialogTitle>
						{furnishedRoom ? "Rearrumar sala" : "Mobiliar sala"}
					</DialogTitle>
					<DialogDescription className="text-pretty">
						{furnishedRoom
							? "Peça uma nova arrumação e confira a prévia. Só esta sala muda."
							: "Escolha a função da sala e confira a prévia."}
					</DialogDescription>
				</DialogHeader>
				<div className="grid min-w-0 gap-4 overflow-y-auto overscroll-contain px-4 max-md:auto-rows-max pt-1 pb-4 sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] md:gap-x-6">
					<div className="grid min-w-0 content-start gap-3">
						<div className="grid min-w-0 gap-1.5">
							<label htmlFor={themeId} className="text-sm font-medium">
								Função da sala
							</label>
							<SelectRoot
								value={theme}
								onValueChange={(next) => {
									if (
										typeof next === "string" &&
										Object.hasOwn(ROOM_FURNISHINGS, next)
									) {
										setTheme(next as RoomFurnishing);
										if (furnishedRoom)
											rearrange({ theme: next as RoomFurnishing });
									}
								}}
							>
								<SelectTrigger id={themeId} className="min-h-[44px]">
									<SelectValue>{ROOM_FURNISHINGS[theme].label}</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{options.map(([value, { label }]) => (
										<SelectItem key={value} value={value}>
											{label}
										</SelectItem>
									))}
								</SelectContent>
							</SelectRoot>
						</div>
						<form
							id={formId}
							className="grid min-w-0 gap-2"
							onSubmit={(event) => {
								event.preventDefault();
								if (renamed !== map && !invalidChoice)
									onApply(
										renamed,
										floorChanged
											? "Piso salvo. A mobília continua no lugar."
											: roomName.trim()
												? "Nome da sala salvo."
												: "Nome da sala removido.",
									);
							}}
						>
							<div className="grid grid-cols-[minmax(0,1fr)] gap-3">
								<div className="grid min-w-32 flex-1 gap-1.5">
									<label htmlFor={nameId} className="text-sm font-medium">
										Nome no mapa
									</label>
									<Input
										id={nameId}
										value={roomName}
										maxLength={60}
										className="h-[44px] min-h-[44px]"
										onChange={(event) => setCustomName(event.target.value)}
									/>
								</div>
								{showFloor && (
									<div className="grid min-w-48 flex-1 gap-1.5">
										<label htmlFor={floorId} className="text-sm font-medium">
											Mosaico do piso
										</label>
										<SelectRoot
											value={choice}
											onValueChange={(next) => {
												if (
													typeof next === "string" &&
													Object.hasOwn(floorChoices, next)
												)
													setChoice(next as FloorChoice);
											}}
										>
											<SelectTrigger id={floorId}>
												<SelectValue>
													<FloorOption choice={choice} />
												</SelectValue>
											</SelectTrigger>
											<SelectContent
												align="end"
												className="min-w-[min(15rem,calc(100vw-3rem))]"
											>
												{(Object.keys(floorChoices) as FloorChoice[]).map(
													(key) => (
														<SelectItem key={key} value={key}>
															<FloorOption choice={key} />
														</SelectItem>
													),
												)}
											</SelectContent>
										</SelectRoot>
									</div>
								)}
							</div>
							{showFloor && (
								<p
									className="text-xs leading-relaxed text-muted-foreground"
									aria-live="polite"
								>
									{!hasName
										? "Remover o nome também remove o mosaico da sala."
										: noSpace
											? "O desenho não cabe aqui. Confira se há 3 × 3 casas de pedra livres no centro e até 32 mosaicos no mapa."
											: choice === "auto"
												? "O desenho acompanha a função da sala e fica visível aos jogadores."
												: "Os jogadores veem o piso na planta e na vista 3D."}
								</p>
							)}
						</form>
					</div>
					<figure className="grid min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] place-items-center gap-2 overflow-hidden rounded-xl border border-border/70 bg-background p-2 md:col-start-2 md:row-span-2 md:row-start-1 max-md:grid-rows-[auto_auto] max-md:[&_canvas]:max-h-[min(23dvh,13rem)]">
						<MapThumbnail map={preview} detailed />
						<figcaption
							aria-live="polite"
							className="px-1 pb-1 text-center text-xs text-muted-foreground"
						>
							{caption}
						</figcaption>
					</figure>
					<div className="grid min-w-0 content-start gap-3 md:col-start-1">
						{room.cells.length >= 25 && (
							<fieldset className="grid grid-cols-3 gap-2">
								<legend className="mb-1.5 text-sm font-medium">Mobília</legend>
								{(Object.keys(densities) as RoomFurnishingDensity[]).map(
									(value) => (
										<Button
											key={value}
											type="button"
											size="touch"
											variant={density === value ? "secondary" : "outline"}
											aria-pressed={density === value}
											onClick={() => chooseDensity(value)}
										>
											{densities[value]}
										</Button>
									),
								)}
							</fieldset>
						)}
						{furnishedRoom && manualItems.length > 0 && (
							<label
								htmlFor={replaceId}
								className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-border/70 bg-background/40 px-3 py-2.5"
							>
								<Checkbox
									id={replaceId}
									aria-labelledby={`${replaceId}-label`}
									aria-describedby={`${replaceId}-hint`}
									checked={replaceManual}
									onCheckedChange={(checked) => {
										setReplaceManual(checked);
										rearrange({ replaceManual: checked });
									}}
									className="mt-0.5"
								/>
								<span className="grid min-w-0 gap-0.5">
									<span
										id={`${replaceId}-label`}
										className="text-sm font-medium"
									>
										Trocar também o que eu coloquei ou ajustei
									</span>
									<span
										id={`${replaceId}-hint`}
										className="text-xs text-muted-foreground"
									>
										{replaceManual ? "Sai da sala: " : "Fica no lugar: "}
										{namesOf(manualItems)}.
									</span>
								</span>
							</label>
						)}
						{removed.length > 0 && (
							<label
								htmlFor={restoreId}
								className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-border/70 bg-background/40 px-3 py-2.5"
							>
								<Checkbox
									id={restoreId}
									aria-labelledby={`${restoreId}-label`}
									aria-describedby={`${restoreId}-hint`}
									checked={restoreRemoved}
									onCheckedChange={(checked) => {
										setRestoreRemoved(checked);
										rearrange(
											{},
											checked ? forgetRemovedFurnishings(map, room) : map,
										);
									}}
									className="mt-0.5"
								/>
								<span className="grid min-w-0 gap-0.5">
									<span
										id={`${restoreId}-label`}
										className="text-sm font-medium"
									>
										Trazer de volta o que eu apaguei
									</span>
									<span
										id={`${restoreId}-hint`}
										className="text-xs text-muted-foreground"
									>
										{restoreRemoved ? "Pode voltar: " : "Continua fora: "}
										{namesOf(removed)}.
									</span>
								</span>
							</label>
						)}
						{furnishedRoom ? (
							<>
								<div className="grid grid-cols-2 gap-2">
									<Button
										type="button"
										size="touch"
										variant={rearranging ? "outline" : "default"}
										className={rearranging ? undefined : "col-span-2"}
										onClick={() => rearrange()}
									>
										{rearranging ? "Outra arrumação" : "Nova arrumação"}
									</Button>
									{view !== "current" && (
										<Button
											type="button"
											size="touch"
											variant="ghost"
											onClick={() => {
												setExhausted(false);
												showCurrent();
											}}
										>
											Ver como está
										</Button>
									)}
									{view === "current" && canComplete && (
										<Button
											type="button"
											size="touch"
											variant="outline"
											className="col-span-2"
											onClick={() => {
												setExhausted(false);
												setView("complete");
											}}
										>
											Só completar o que falta
										</Button>
									)}
								</div>
								<p className="text-xs leading-relaxed text-muted-foreground">
									Portas, escadas, pistas e o resto do mapa ficam como estão.
								</p>
							</>
						) : (
							<Button
								type="button"
								size="touch"
								variant="outline"
								onClick={() => setSeed((value) => (value + 0x9e3779b9) >>> 0)}
							>
								Outra variação
							</Button>
						)}
					</div>
				</div>
				<div className="flex min-w-0 flex-wrap items-center justify-end gap-2 border-t border-border/70 bg-card-elevated px-4 py-3 sm:px-6">
					{(!saveDetails || !canFurnish) && (
						<Button
							type="button"
							variant="ghost"
							size="touch"
							onClick={onClose}
						>
							{canApply || saveDetails ? "Cancelar" : "Fechar"}
						</Button>
					)}
					{saveDetails && (
						<Button
							type="submit"
							form={formId}
							variant={canApply ? "outline" : "default"}
							className="min-w-0 whitespace-normal"
							size="touch"
							disabled={invalidChoice}
						>
							{floorChanged
								? currentName === roomName.trim()
									? "Salvar só o piso"
									: "Salvar nome e piso"
								: "Salvar só o nome"}
						</Button>
					)}
					{canFurnish && (
						<Button
							type="button"
							size="touch"
							disabled={!canApply}
							onClick={() =>
								onApply(
									furnished,
									rearranging
										? "Sala rearrumada. O resto do mapa não mudou. Use Desfazer para voltar."
										: undefined,
								)
							}
						>
							{rearranging ? "Usar esta arrumação" : "Aplicar à sala"}
						</Button>
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
