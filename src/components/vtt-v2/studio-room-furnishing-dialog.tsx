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
	const replaceId = useId();
	const nameId = useId();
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
	const renamed = nameStudioRoom(map, room, roomName);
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
			preview: roomFurnishingPreview(next, room),
			objects: props.length,
			lights: effects.length,
		};
	}, [base, room, theme, seed, density]);
	const hasChanges = draft.objects + draft.lights > 0;
	const canApply =
		hasChanges &&
		(!replace || map.props.length === base.props.length || draft.objects > 0);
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
			<DialogContent className="max-h-[calc(100dvh-1.5rem)] grid-cols-[minmax(0,1fr)] gap-4 overflow-y-auto overscroll-contain sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Mobiliar sala</DialogTitle>
					<DialogDescription>
						Escolha a função da sala e veja como o mobiliário ficará no mapa.
					</DialogDescription>
				</DialogHeader>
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
						<SelectTrigger id={themeId} className="min-h-11">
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
					className="flex flex-wrap items-end gap-2"
					onSubmit={(event) => {
						event.preventDefault();
						if (renamed !== map)
							onApply(
								renamed,
								roomName.trim()
									? "Nome da sala salvo."
									: "Nome da sala removido.",
							);
					}}
				>
					<div className="grid min-w-28 flex-1 gap-1.5">
						<label htmlFor={nameId} className="text-sm font-medium">
							Nome no mapa
						</label>
						<Input
							id={nameId}
							value={roomName}
							maxLength={60}
							className="min-h-11"
							onChange={(event) => setCustomName(event.target.value)}
						/>
					</div>
					<Button
						type="submit"
						variant="outline"
						size="touch"
						disabled={renamed === map}
					>
						Salvar só o nome
					</Button>
				</form>

				{room.cells.length >= 25 && (
					<fieldset className="grid grid-cols-2 gap-2">
						<legend className="mb-1.5 text-sm font-medium">Mobiliário</legend>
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
						className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-border/70 bg-background/40 px-3 py-2.5"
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
							<span id={`${replaceId}-label`} className="text-sm font-medium">
								Substituir mobília gerada
							</span>
							<span
								id={`${replaceId}-hint`}
								className="text-xs text-muted-foreground"
							>
								Renova móveis e arandelas gerados. Pistas, passagens e peças
								colocadas ou ajustadas à mão ficam no lugar.
							</span>
						</span>
					</label>
				)}
				<figure className="grid min-w-0 place-items-center gap-2 rounded-xl border border-border/70 bg-background p-2">
					<MapThumbnail map={draft.preview} detailed />
					<figcaption
						aria-live="polite"
						className="text-center text-xs text-muted-foreground"
					>
						{canApply
							? summary
							: canReplace && !replace
								? "Para refazer esta sala, marque Substituir mobília gerada."
								: "Sem espaço para a mobília desta variação."}
					</figcaption>
				</figure>
				<div className="flex flex-wrap justify-end gap-2">
					<Button
						type="button"
						size="touch"
						variant="outline"
						onClick={() => setSeed((value) => (value + 0x9e3779b9) >>> 0)}
					>
						Outra variação
					</Button>
					<Button
						type="button"
						size="touch"
						disabled={!canApply}
						onClick={() =>
							onApply(nameStudioRoom(draft.next, room, roomName, theme))
						}
					>
						{replace ? "Substituir na sala" : "Aplicar à sala"}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
