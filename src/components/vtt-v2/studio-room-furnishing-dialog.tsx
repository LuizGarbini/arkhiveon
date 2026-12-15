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
import { paintFloorInlays } from "./studio-floor-art";
import { type FloorChoice, studioFloorInlays } from "./studio-floor-inlays";
import type { StudioMap } from "./studio-model";
import {
	type findStudioRoom,
	furnishStudioRoom,
	labelsForStudioRoom,
	nameStudioRoom,
	ROOM_FURNISHINGS,
	type RoomFurnishing,
	type RoomFurnishingDensity,
	roomFurnishingPreview,
	withoutStudioRoomFurnishing,
} from "./studio-room-furnishing";

const themes = Object.entries(ROOM_FURNISHINGS);
const floorChoices = {
	auto: "Automático",
	none: "Sem mosaico",
	compass: "Rosa dos ventos",
	rose: "Rosácea",
	vigil: "Ampulheta",
	sun: "Sol dourado",
} satisfies Record<FloorChoice, string>;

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
	map,
	room,
	onClose,
	onApply,
}: {
	map: StudioMap;
	room: NonNullable<ReturnType<typeof findStudioRoom>>;
	onClose: () => void;
	onApply: (map: StudioMap, notice?: string) => void;
}) {
	const themeId = useId();
	const formId = useId();
	const replaceId = useId();
	const nameId = useId();
	const floorId = useId();
	const [replace, setReplace] = useState(false);
	const emptyRoom = useMemo(
		() => withoutStudioRoomFurnishing(map, room),
		[map, room],
	);
	const canReplace = emptyRoom !== map;
	const base = replace ? emptyRoom : map;
	const currentLabel = labelsForStudioRoom(map, room)[0];
	const currentName = currentLabel?.name;
	const [theme, setTheme] = useState<RoomFurnishing>(
		() =>
			currentLabel?.purpose ??
			(themes.find(([, { label }]) => label === currentName)?.[0] as
				| RoomFurnishing
				| undefined) ??
			"crypt",
	);
	const [customName, setCustomName] = useState<string | undefined>(
		currentName && ROOM_FURNISHINGS[theme].label !== currentName
			? currentName
			: undefined,
	);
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
	const [density, setDensity] = useState<RoomFurnishingDensity>("full");
	const draft = useMemo(() => {
		const { props, effects } = furnishStudioRoom(
			base,
			room,
			theme,
			seed,
			density,
		);
		const next = {
			...base,
			props: [...base.props, ...props],
			effects: [...base.effects, ...effects],
			layers: { ...base.layers, objects: true },
		};
		return {
			next,
			objects: props.length,
			lights: effects.length,
		};
	}, [base, room, theme, seed, density]);
	const furnished = useMemo(
		() => nameStudioRoom(draft.next, room, roomName, theme, choice),
		[draft.next, room, roomName, theme, choice],
	);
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
	const hasChanges = draft.objects + draft.lights > 0;
	const canFurnish =
		hasChanges &&
		(!replace || map.props.length === base.props.length || draft.objects > 0);
	const canApply = canFurnish && !invalidChoice;
	const saveDetails = renamed !== map;
	const summary = [
		draft.objects
			? `${draft.objects} ${draft.objects === 1 ? "móvel" : "móveis"}`
			: "",
		draft.lights
			? `${draft.lights} ${draft.lights === 1 ? "arandela" : "arandelas"}`
			: "",
	]
		.filter(Boolean)
		.join(" · ");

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
					<DialogTitle>Mobiliar sala</DialogTitle>
					<DialogDescription className="text-pretty">
						Escolha a função da sala e confira a prévia.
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
									)
										setTheme(next as RoomFurnishing);
								}}
							>
								<SelectTrigger id={themeId} className="min-h-[44px]">
									<SelectValue>{ROOM_FURNISHINGS[theme].label}</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{themes.map(([value, { label }]) => (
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
							{canFurnish
								? summary
								: canReplace && !replace
									? "Mobília atual"
									: "Sem espaço para os móveis desta variação."}
						</figcaption>
					</figure>
					<div className="grid min-w-0 content-start gap-3 md:col-start-1">
						{room.cells.length >= 25 && (
							<fieldset className="grid grid-cols-2 gap-2">
								<legend className="mb-1.5 text-sm font-medium">
									Mobiliário
								</legend>
								<Button
									type="button"
									size="touch"
									variant={density === "essential" ? "secondary" : "outline"}
									aria-pressed={density === "essential"}
									onClick={() => setDensity("essential")}
								>
									Essencial
								</Button>
								<Button
									type="button"
									size="touch"
									variant={density === "full" ? "secondary" : "outline"}
									aria-pressed={density === "full"}
									onClick={() => setDensity("full")}
								>
									Completo
								</Button>
							</fieldset>
						)}
						{canReplace && (
							<label
								htmlFor={replaceId}
								className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-border/70 bg-background/40 px-3 py-2.5"
							>
								<Checkbox
									id={replaceId}
									aria-labelledby={`${replaceId}-label`}
									aria-describedby={`${replaceId}-hint`}
									checked={replace}
									onCheckedChange={setReplace}
									className="mt-0.5"
								/>
								<span className="grid min-w-0 gap-0.5">
									<span
										id={`${replaceId}-label`}
										className="text-sm font-medium"
									>
										Substituir mobília gerada
									</span>
									<span
										id={`${replaceId}-hint`}
										className="text-xs text-muted-foreground"
									>
										Mantém pistas, passagens e peças ajustadas à mão.
									</span>
								</span>
							</label>
						)}
						{(!canReplace || replace || hasChanges) && (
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
							onClick={() => onApply(furnished)}
						>
							{replace ? "Substituir na sala" : "Aplicar à sala"}
						</Button>
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
