import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
	type GeneratedMap,
	groundGrid,
	MAP_GROUNDS,
	MAP_MAKER_KINDS,
	MAP_MAKER_SIZES,
	type MapGround,
	type MapMakerKind,
	type MapMakerSizeId,
} from "@/lib/vtt/map-maker-generate";
import { mapPreviewUrl } from "@/lib/vtt/map-maker-paint";

const chip =
	"inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-medium ring-1 ring-inset transition-[background-color,color,box-shadow] duration-150 active:scale-[0.98]";
const chipOn = "bg-primary/15 text-primary ring-primary/50";
const chipOff =
	"text-muted-foreground ring-border [@media(hover:hover)]:hover:bg-accent [@media(hover:hover)]:hover:text-foreground";

const legend = "mb-2 text-sm font-medium text-foreground";

/** A aba "Gerar": tipo, tamanho, prévia e "Gerar outro". */
export function VTTMapMakerPanel({
	kind,
	size,
	map,
	previewUrl,
	onKind,
	onSize,
	onAgain,
}: {
	kind: MapMakerKind;
	size: MapMakerSizeId;
	map: GeneratedMap;
	/** `null` quando o navegador não consegue pintar a prévia. */
	previewUrl: string | null;
	onKind: (kind: MapMakerKind) => void;
	onSize: (size: MapMakerSizeId) => void;
	onAgain: () => void;
}) {
	const doors = map.segments.filter((segment) => segment.kind === "door");
	const walls = map.segments.length - doors.length;
	return (
		<div className="flex flex-col gap-5 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] md:items-start md:gap-7">
			<div className="flex flex-col gap-5">
				<fieldset>
					<legend className={legend}>Tipo de mapa</legend>
					<div className="grid grid-cols-2 gap-1.5">
						{MAP_MAKER_KINDS.map((option) => (
							<button
								key={option.id}
								type="button"
								aria-pressed={kind === option.id}
								onClick={() => onKind(option.id)}
								className={cn(
									chip,
									"px-2 text-center",
									kind === option.id ? chipOn : chipOff,
								)}
							>
								{option.label}
							</button>
						))}
					</div>
					<p className="mt-2 text-xs text-muted-foreground">
						{MAP_MAKER_KINDS.find((option) => option.id === kind)?.hint}
					</p>
				</fieldset>
				<fieldset>
					<legend className={legend}>Tamanho</legend>
					<div className="grid grid-cols-3 gap-1.5">
						{MAP_MAKER_SIZES.map((option) => (
							<button
								key={option.id}
								type="button"
								aria-pressed={size === option.id}
								aria-label={`${option.label}, ${option.columns} por ${option.rows} casas`}
								onClick={() => onSize(option.id)}
								className={cn(
									chip,
									"flex-col gap-0 px-1 py-1.5",
									size === option.id ? chipOn : chipOff,
								)}
							>
								{option.label}
								<span className="text-xs font-normal tabular-nums opacity-80">
									{option.columns} × {option.rows}
								</span>
							</button>
						))}
					</div>
				</fieldset>
				<p className="text-xs text-muted-foreground">
					O mapa é feito aqui mesmo, na hora, e já vem com as paredes para a
					linha de visão. Na mesa você muda o que quiser.
				</p>
			</div>

			<div className="flex flex-col gap-3">
				<div
					className="relative w-full overflow-hidden rounded-2xl bg-muted ring-1 ring-border"
					style={{ aspectRatio: `${map.columns} / ${map.rows}` }}
				>
					{previewUrl ? (
						<img
							src={previewUrl}
							alt="Prévia do mapa gerado"
							draggable={false}
							className="absolute inset-0 size-full object-fill"
						/>
					) : (
						<p className="absolute inset-0 flex items-center justify-center px-4 text-center text-sm text-muted-foreground">
							A prévia não pôde ser pintada neste navegador.
						</p>
					)}
				</div>
				<div className="flex flex-wrap items-center justify-between gap-2">
					<p className="text-xs text-muted-foreground tabular-nums">
						{map.columns} × {map.rows} casas · {walls} paredes
						{doors.length > 0 &&
							` · ${doors.length} ${doors.length === 1 ? "porta" : "portas"}`}
					</p>
					<Button
						type="button"
						variant="outline"
						className="h-11 rounded-xl px-4"
						onClick={onAgain}
					>
						Gerar outro
					</Button>
				</div>
			</div>
		</div>
	);
}

/** A aba "Em branco": só a grade (padrão) ou um piso pintado, e o tamanho. */
export function VTTMapMakerGround({
	ground,
	columns,
	rows,
	onGround,
	onSize,
}: {
	ground: MapGround | null;
	columns: number;
	rows: number;
	onGround: (ground: MapGround | null) => void;
	onSize: (columns: number, rows: number) => void;
}) {
	const swatch = useMemo(
		() => (ground ? mapPreviewUrl(groundGrid(ground, 12, 5), 28) : null),
		[ground],
	);
	return (
		<div className="mx-auto flex max-w-xl flex-col gap-5 pt-2">
			<div>
				<p className="font-display text-base font-semibold text-foreground">
					Uma mesa lisa, só com a grade
				</p>
				<p className="mt-1 text-sm text-muted-foreground">
					Bom para combate improvisado ou para desenhar paredes do zero. Se
					quiser, escolha um piso. O tamanho também muda no próximo passo.
				</p>
			</div>
			<fieldset>
				<legend className={legend}>Piso</legend>
				<div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
					<button
						type="button"
						aria-pressed={ground === null}
						onClick={() => onGround(null)}
						className={cn(chip, "px-2", ground === null ? chipOn : chipOff)}
					>
						Só a grade
					</button>
					{MAP_GROUNDS.map((option) => (
						<button
							key={option.id}
							type="button"
							aria-pressed={ground === option.id}
							onClick={() => onGround(option.id)}
							className={cn(
								chip,
								"px-2",
								ground === option.id ? chipOn : chipOff,
							)}
						>
							{option.label}
						</button>
					))}
				</div>
				{swatch && (
					<div className="mt-3 h-20 overflow-hidden rounded-2xl bg-muted ring-1 ring-border">
						<img
							src={swatch}
							alt={`Amostra do piso: ${MAP_GROUNDS.find((option) => option.id === ground)?.label}`}
							draggable={false}
							className="size-full object-cover"
						/>
					</div>
				)}
			</fieldset>
			<fieldset>
				<legend className={legend}>Tamanho</legend>
				<div className="grid grid-cols-3 gap-1.5">
					{MAP_MAKER_SIZES.map((option) => {
						const on = columns === option.columns && rows === option.rows;
						return (
							<button
								key={option.id}
								type="button"
								aria-pressed={on}
								aria-label={`${option.label}, ${option.columns} por ${option.rows} casas`}
								onClick={() => onSize(option.columns, option.rows)}
								className={cn(
									chip,
									"flex-col gap-0 px-1 py-1.5",
									on ? chipOn : chipOff,
								)}
							>
								{option.label}
								<span className="text-xs font-normal tabular-nums opacity-80">
									{option.columns} × {option.rows}
								</span>
							</button>
						);
					})}
				</div>
				<p className="mt-2 text-xs text-muted-foreground tabular-nums">
					Agora: {columns} × {rows} casas.
				</p>
			</fieldset>
		</div>
	);
}
