import { useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { MapThumbnail } from "./map-canvas";
import type { StudioMap } from "./studio-model";
import {
	type findStudioRoom,
	furnishStudioRoom,
	ROOM_FURNISHINGS,
	type RoomFurnishing,
	roomFurnishingPreview,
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
	onApply: (map: StudioMap) => void;
}) {
	const themeId = useId();
	const [theme, setTheme] = useState<RoomFurnishing>("crypt");
	const [seed, setSeed] = useState(1);
	const draft = useMemo(() => {
		const { props, effects } = furnishStudioRoom(map, room, theme, seed);
		const next = {
			...map,
			props: [...map.props, ...props],
			effects: [...map.effects, ...effects],
			layers: { ...map.layers, objects: true },
		};
		return {
			next,
			preview: roomFurnishingPreview(next, room),
			objects: props.length,
			lights: effects.length,
		};
	}, [map, room, theme, seed]);
	const hasChanges = draft.objects + draft.lights > 0;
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
						Escolha a função da sala. As paredes, as passagens e os objetos
						existentes ficam no lugar.
					</DialogDescription>
				</DialogHeader>
				<div className="grid min-w-0 gap-1.5">
					<label htmlFor={themeId} className="text-sm font-medium">
						Função da sala
					</label>
					<Select
						id={themeId}
						value={theme}
						onChange={(event) => {
							const next = event.target.value;
							if (Object.hasOwn(ROOM_FURNISHINGS, next))
								setTheme(next as RoomFurnishing);
						}}
					>
						{themes.map(([value, { label }]) => (
							<option key={value} value={value}>
								{label}
							</option>
						))}
					</Select>
				</div>
				<figure className="grid min-w-0 place-items-center gap-2 rounded-xl border border-border/70 bg-background p-2">
					<MapThumbnail map={draft.preview} detailed />
					<figcaption
						aria-live="polite"
						className="text-center text-xs text-muted-foreground"
					>
						{hasChanges
							? summary
							: "Esta sala já está mobiliada ou ficou sem espaço livre."}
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
						disabled={!hasChanges}
						onClick={() => onApply(draft.next)}
					>
						Aplicar à sala
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
