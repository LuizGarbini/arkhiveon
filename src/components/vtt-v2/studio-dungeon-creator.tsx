import { useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	SelectContent,
	SelectItem,
	SelectRoot,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { MapThumbnail } from "./map-canvas";
import {
	createDungeonDraft,
	DUNGEON_ROOM_COUNTS,
	DUNGEON_THEMES,
	type DungeonRoomCount,
	type DungeonTheme,
} from "./studio-dungeon";
import type { StudioMap } from "./studio-model";

const themes = (Object.keys(DUNGEON_THEMES) as DungeonTheme[]).map((value) => ({
	value,
	label: DUNGEON_THEMES[value],
}));
const roomSizes = DUNGEON_ROOM_COUNTS.map((value) => ({
	value,
	label: `${value} salas`,
}));
const blockSizes = DUNGEON_ROOM_COUNTS.map((value) => ({
	value,
	label: `${value} construções`,
}));

export function DungeonCreator({
	onOpen,
}: {
	onOpen: (map: StudioMap) => void;
}) {
	const themeId = useId();
	const sizeId = useId();
	const [theme, setTheme] = useState<DungeonTheme>("crypt");
	const [size, setSize] = useState<DungeonRoomCount>(6);
	const sizes = theme === "canal" ? blockSizes : roomSizes;
	const [seed, setSeed] = useState(() =>
		Math.floor(Math.random() * 0x100000000),
	);
	const map = useMemo(
		() => createDungeonDraft(theme, size, seed),
		[theme, size, seed],
	);

	return (
		<div className="grid min-w-0 gap-3">
			<div className="grid grid-cols-2 gap-3">
				<div className="grid min-w-0 gap-1.5">
					<span
						id={themeId}
						className="text-xs font-medium text-muted-foreground"
					>
						Tema
					</span>
					<SelectRoot<DungeonTheme>
						value={theme}
						items={themes}
						onValueChange={(next) => {
							if (next) setTheme(next);
						}}
					>
						<SelectTrigger
							aria-labelledby={themeId}
							className="min-h-11 w-full"
						>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{themes.map(({ value, label }) => (
								<SelectItem key={value} value={value}>
									{label}
								</SelectItem>
							))}
						</SelectContent>
					</SelectRoot>
				</div>
				<div className="grid min-w-0 gap-1.5">
					<span
						id={sizeId}
						className="text-xs font-medium text-muted-foreground"
					>
						Tamanho
					</span>
					<SelectRoot<DungeonRoomCount>
						value={size}
						items={sizes}
						onValueChange={(next) => {
							if (next) setSize(next);
						}}
					>
						<SelectTrigger aria-labelledby={sizeId} className="min-h-11 w-full">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{sizes.map(({ value, label }) => (
								<SelectItem key={value} value={value}>
									{label}
								</SelectItem>
							))}
						</SelectContent>
					</SelectRoot>
				</div>
			</div>

			<figure className="grid place-items-center gap-2 rounded-xl border border-border/70 bg-background p-2">
				<MapThumbnail map={map} detailed />
				<figcaption className="text-xs text-muted-foreground">
					{map.name} · {map.width} × {map.height} casas
				</figcaption>
			</figure>

			<div className="flex flex-wrap justify-end gap-2">
				<Button
					type="button"
					variant="outline"
					size="touch"
					onClick={() => setSeed((value) => (value + 0x9e3779b9) >>> 0)}
				>
					Outra variação
				</Button>
				<Button
					type="button"
					size="touch"
					onClick={() => onOpen({ ...map, id: crypto.randomUUID() })}
				>
					Abrir no editor
				</Button>
			</div>
		</div>
	);
}
