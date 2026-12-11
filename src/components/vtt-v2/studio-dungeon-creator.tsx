import { useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
	SelectContent,
	SelectItem,
	SelectRoot,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { MapThumbnail } from "./map-canvas";
import {
	createCryptLevels,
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
	onOpen: (map: StudioMap, related?: StudioMap[]) => void;
}) {
	const themeId = useId();
	const sizeId = useId();
	const levelsId = useId();
	const [theme, setTheme] = useState<DungeonTheme>("crypt");
	const [size, setSize] = useState<DungeonRoomCount>(6);
	const [twoLevels, setTwoLevels] = useState(false);
	const [lowerPreview, setLowerPreview] = useState(false);
	const connected = theme === "crypt" && twoLevels;
	const sizes = theme === "canal" ? blockSizes : roomSizes;
	const [seed, setSeed] = useState(() =>
		Math.floor(Math.random() * 0x100000000),
	);
	const levels = useMemo(
		() =>
			connected
				? createCryptLevels(size, seed)
				: [createDungeonDraft(theme, size, seed)],
		[connected, theme, size, seed],
	);
	const map = levels[connected && lowerPreview ? 1 : 0];

	function openGeneratedMap() {
		if (!connected) {
			onOpen({ ...map, id: crypto.randomUUID() });
			return;
		}
		const [upper, lower] = createCryptLevels(size, seed, [
			crypto.randomUUID(),
			crypto.randomUUID(),
		]);
		onOpen(upper, [lower]);
	}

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
							if (!next) return;
							setTheme(next);
							setLowerPreview(false);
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
						{connected ? "Salas por andar" : "Tamanho"}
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

			{theme === "crypt" && (
				<label
					id={`${levelsId}-label`}
					htmlFor={levelsId}
					className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"
				>
					<Checkbox
						id={levelsId}
						aria-labelledby={`${levelsId}-label`}
						checked={twoLevels}
						onCheckedChange={(checked) => {
							setTwoLevels(checked);
							setLowerPreview(false);
						}}
					/>
					Gerar ossuário no andar inferior
				</label>
			)}
			{connected && (
				<fieldset className="flex flex-wrap gap-2">
					<legend className="sr-only">Prévia do andar</legend>
					<Button
						type="button"
						size="touch"
						variant={lowerPreview ? "ghost" : "secondary"}
						aria-pressed={!lowerPreview}
						onClick={() => setLowerPreview(false)}
					>
						Cripta
					</Button>
					<Button
						type="button"
						size="touch"
						variant={lowerPreview ? "secondary" : "ghost"}
						aria-pressed={lowerPreview}
						onClick={() => setLowerPreview(true)}
					>
						Ossuário
					</Button>
				</fieldset>
			)}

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
				<Button type="button" size="touch" onClick={openGeneratedMap}>
					{connected ? "Abrir os dois andares" : "Abrir no editor"}
				</Button>
			</div>
		</div>
	);
}
