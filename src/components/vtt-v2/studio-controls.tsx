import {
	Box,
	ChevronDown,
	CloudRain,
	Eye,
	EyeOff,
	Flame,
	FlameKindling,
	FolderOpen,
	ImagePlus,
	Layers3,
	Map as MapIcon,
	Plus,
	RectangleHorizontal,
	Search,
	Snowflake,
	Sparkles,
	Trash2,
	Wand2,
	Waves,
	Wind,
} from "lucide-react";
import {
	useDeferredValue,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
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
	SelectGroup,
	SelectGroupLabel,
	SelectItem,
	SelectRoot,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { MapThumbnail } from "./map-canvas";
import { MAP_CATALOG, MAP_CATEGORIES } from "./map-catalog";
import {
	EFFECTS,
	type EffectKind,
	LAYERS,
	type Layer,
	type SceneEffect,
	STUDIO_LANTERN_MAX_CELLS,
	studioLanternLevel,
	studioLanternRadiusInCells,
} from "./scene-preview";
import {
	ASSET_COLLECTIONS,
	ASSETS,
	type AssetCollection,
	objectArt,
} from "./studio-assets";
import { DungeonCreator } from "./studio-dungeon-creator";
import {
	FINISH_STYLES,
	type FinishStyle,
	type MapFinish,
} from "./studio-finish";
import {
	type Cell,
	MAX_STUDIO_GRID_SIZE,
	type MapDoor,
	type MapProp,
	type StudioMap,
} from "./studio-model";
import {
	STUDIO_INTERIORS,
	type StudioInteriorKind,
} from "./studio-passage-destination";

export function FinishDialog({
	open,
	setOpen,
	finish,
	onApply,
	onVaryArea,
}: {
	open: boolean;
	setOpen: (open: boolean) => void;
	finish?: MapFinish;
	onApply: (finish?: MapFinish) => void;
	onVaryArea: () => void;
}) {
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogContent className="sm:max-w-md" closeButtonSize="icon-touch">
				<DialogHeader>
					<DialogTitle>Acabamento do terreno</DialogTitle>
					<DialogDescription>
						Escolha como o Studio combina margens, materiais, sombras e água em
						movimento.
					</DialogDescription>
				</DialogHeader>
				<div className="grid gap-2">
					{(Object.keys(FINISH_STYLES) as FinishStyle[]).map((style) => (
						<Button
							key={style}
							type="button"
							variant={style === finish?.style ? "secondary" : "outline"}
							className="h-auto min-h-[44px] justify-start gap-3 px-3 py-2.5 text-left"
							onClick={() =>
								onApply({ style, seed: ((finish?.seed ?? 0) + 1) >>> 0 })
							}
						>
							{style === "harbor" ? <Waves /> : <MapIcon />}
							<span className="grid gap-0.5 whitespace-normal">
								<span>{FINISH_STYLES[style].label}</span>
								<span className="text-xs font-normal text-muted-foreground">
									{style === finish?.style
										? "Gerar outra variação"
										: FINISH_STYLES[style].description}
								</span>
							</span>
						</Button>
					))}
				</div>
				{finish && (
					<div className="flex flex-wrap gap-2">
						<Button
							type="button"
							variant="outline"
							size="touch"
							onClick={onVaryArea}
						>
							Variar só uma área
						</Button>
						<Button
							type="button"
							variant="ghost"
							size="touch"
							onClick={() => onApply()}
						>
							Remover acabamento
						</Button>
					</div>
				)}
			</DialogContent>
		</Dialog>
	);
}

const expansionSides = [
	["left", "À esquerda"],
	["right", "À direita"],
	["top", "Acima"],
	["bottom", "Abaixo"],
] as const;
const emptyExpansion = { left: "", right: "", top: "", bottom: "" };

export function MapSizeDialog({
	open,
	setOpen,
	map,
	onResize,
}: {
	open: boolean;
	setOpen: (open: boolean) => void;
	map: StudioMap;
	onResize: (width: number, height: number, offset: Cell) => void;
}) {
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogContent className="sm:max-w-md" closeButtonSize="icon-touch">
				<DialogHeader>
					<DialogTitle>Ampliar mapa</DialogTitle>
					<DialogDescription>
						Escolha quantas casas acrescentar em cada lado.
					</DialogDescription>
				</DialogHeader>
				{open && <MapExpansionForm map={map} onResize={onResize} />}
			</DialogContent>
		</Dialog>
	);
}

function MapExpansionForm({
	map,
	onResize,
}: {
	map: StudioMap;
	onResize: (width: number, height: number, offset: Cell) => void;
}) {
	const [expansion, setExpansion] = useState(emptyExpansion);
	const id = useId();
	const { left, right, top, bottom } = expansion;
	const width = map.width + Number(left) + Number(right);
	const height = map.height + Number(top) + Number(bottom);
	const invalid = Object.values(expansion).some(
		(value) => !/^\d*$/.test(value),
	);
	const exceedsLimit =
		width > MAX_STUDIO_GRID_SIZE || height > MAX_STUDIO_GRID_SIZE;
	const grows = width > map.width || height > map.height;
	const canApply = !invalid && !exceedsLimit && grows;
	return (
		<form
			className="space-y-4"
			onSubmit={(event) => {
				event.preventDefault();
				if (canApply)
					onResize(width, height, { col: Number(left), row: Number(top) });
			}}
		>
			<div className="grid grid-cols-2 gap-3">
				{expansionSides.map(([side, label]) => (
					<label
						key={side}
						htmlFor={`${id}-${side}`}
						className="grid gap-1.5 text-sm"
					>
						{label}
						<Input
							id={`${id}-${side}`}
							type="text"
							inputMode="numeric"
							maxLength={3}
							placeholder="0"
							value={expansion[side]}
							onChange={(event) => {
								const value = event.currentTarget.value;
								setExpansion((current) => ({ ...current, [side]: value }));
							}}
							className="min-h-[44px] text-base tabular-nums"
						/>
					</label>
				))}
			</div>
			<div className="space-y-2">
				{!invalid && !exceedsLimit && (
					<div
						aria-hidden="true"
						className="relative h-24 overflow-hidden rounded-lg border border-primary/40 bg-primary/15"
					>
						<div
							className="absolute grid place-items-center overflow-hidden border border-border/70 bg-card-elevated px-1 text-center text-xs font-medium text-foreground"
							style={{
								left: `${(Number(left) / width) * 100}%`,
								top: `${(Number(top) / height) * 100}%`,
								width: `${(map.width / width) * 100}%`,
								height: `${(map.height / height) * 100}%`,
							}}
						>
							Mapa atual
						</div>
					</div>
				)}
				<output className="block text-sm tabular-nums text-muted-foreground">
					{invalid
						? "Informe um número inteiro a partir de zero."
						: exceedsLimit
							? `O mapa pode ter até ${MAX_STUDIO_GRID_SIZE} casas de cada lado.`
							: `${width} × ${height} casas`}
				</output>
			</div>
			<div className="flex justify-end">
				<Button type="submit" size="touch" disabled={!canApply}>
					Ampliar
				</Button>
			</div>
		</form>
	);
}

export const EFFECT_CHOICES = [
	{ id: "water", Icon: Waves, why: "Anime a água dentro de um contorno." },
	{ id: "mist", Icon: Wind, why: "Cubra uma área com bruma em movimento." },
	{ id: "lantern", Icon: Flame, why: "Coloque um ponto de luz pulsante." },
	{
		id: "lava",
		Icon: FlameKindling,
		why: "Crie correntes incandescentes e bolhas dentro da área.",
	},
	{
		id: "rain",
		Icon: CloudRain,
		why: "Faça chover sobre uma área ao ar livre.",
	},
	{ id: "snow", Icon: Snowflake, why: "Espalhe flocos de neve ao vento." },
	{
		id: "embers",
		Icon: Sparkles,
		why: "Faça brasas subirem de uma forja, fogueira ou rio de lava.",
	},
] as const;

function searchText(text: string) {
	return text
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase();
}

const PAGE_SIZE = 9;

export function NewMapDialog({
	open,
	setOpen,
	maps,
	current,
	onTemplate,
	onGenerate,
	onOpen,
	onImport,
}: {
	open: boolean;
	setOpen: (open: boolean) => void;
	maps: StudioMap[];
	current: string;
	onTemplate: (template: string) => void;
	onGenerate: (map: StudioMap, related?: StudioMap[]) => void;
	onOpen: (map: StudioMap) => void;
	onImport: () => void;
}) {
	const [query, setQuery] = useState("");
	const [category, setCategory] = useState("Todos");
	const [tab, setTab] = useState<"catalog" | "saved" | "dungeon">("catalog");
	const [page, setPage] = useState(0);
	const deferred = useDeferredValue(query);
	const filters = ["Todos", ...MAP_CATEGORIES];
	const results = MAP_CATALOG.filter(
		(entry) =>
			(category === "Todos" || entry.category === category) &&
			searchText(
				`${entry.name} ${entry.description} ${entry.resolution ? "alta resolução" : ""}`,
			).includes(searchText(deferred.trim())),
	);
	const lastPage = Math.max(0, Math.ceil(results.length / PAGE_SIZE) - 1);
	const currentPage = Math.min(page, lastPage);
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogContent
				className="studio-new-dialog sm:max-w-4xl"
				closeButtonSize="icon-touch"
			>
				<DialogHeader>
					<DialogTitle>Novo mapa</DialogTitle>
					<DialogDescription>
						Gere uma planta completa em segundos, abra um local pronto ou comece
						do zero.
					</DialogDescription>
				</DialogHeader>
				<div className="studio-catalog-actions">
					<Button
						type="button"
						variant={tab === "saved" ? "outline" : "default"}
						size="touch"
						aria-pressed={tab === "dungeon"}
						onClick={() => setTab(tab === "dungeon" ? "catalog" : "dungeon")}
					>
						<Wand2 /> Gerar planta
					</Button>
					<Button
						type="button"
						variant="outline"
						size="touch"
						onClick={() => onTemplate("blank")}
					>
						<RectangleHorizontal /> Mapa em branco
					</Button>
					<Button
						type="button"
						variant="outline"
						size="touch"
						onClick={onImport}
					>
						<ImagePlus /> Importar uma imagem
					</Button>
					<Button
						type="button"
						variant={tab === "saved" ? "default" : "outline"}
						size="touch"
						aria-pressed={tab === "saved"}
						onClick={() => setTab(tab === "saved" ? "catalog" : "saved")}
					>
						<FolderOpen />{" "}
						{tab === "saved" ? "Voltar ao catálogo" : "Meus mapas"}
					</Button>
				</div>
				{tab === "dungeon" ? (
					<DungeonCreator onOpen={onGenerate} />
				) : tab === "catalog" ? (
					<>
						<fieldset className="grid grid-cols-2 gap-2 rounded-xl border border-border/70 p-3">
							<legend className="px-1 text-sm font-medium text-foreground">
								Rascunhos para experimentar
							</legend>
							{(Object.keys(FINISH_STYLES) as FinishStyle[]).map((style) => (
								<Button
									key={style}
									type="button"
									variant="outline"
									size="touch"
									className="h-auto min-h-[44px] min-w-0 whitespace-normal leading-tight"
									onClick={() => onTemplate(style)}
								>
									{style === "harbor" ? <Waves /> : <MapIcon />}{" "}
									{FINISH_STYLES[style].label}
								</Button>
							))}
						</fieldset>
						<div className="studio-catalog-search">
							<Search size={17} aria-hidden="true" />
							<Input
								className="min-h-[44px] ps-10"
								type="search"
								aria-label="Buscar mapas"
								placeholder="Busque por casa, porto, floresta…"
								value={query}
								onChange={(event) => {
									setQuery(event.target.value);
									setPage(0);
								}}
							/>
						</div>
						<fieldset
							className="studio-filters studio-catalog-filters"
							aria-label="Categoria do mapa"
						>
							{filters.map((filter) => (
								<button
									key={filter}
									type="button"
									aria-pressed={category === filter}
									onClick={() => {
										setCategory(filter);
										setPage(0);
									}}
								>
									{filter}
								</button>
							))}
						</fieldset>
						<div className="studio-catalog-heading">
							<h3>Locais prontos</h3>
							<output>
								{results.length} {results.length === 1 ? "mapa" : "mapas"}
							</output>
						</div>
						{results.length === 0 ? (
							<p className="studio-catalog-empty">
								Nenhum local encontrado. Experimente outro termo ou categoria.
							</p>
						) : (
							<div className="studio-templates">
								{results
									.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)
									.map((entry) => (
										<button
											type="button"
											className="studio-template"
											key={entry.id}
											onClick={() => onTemplate(entry.id)}
										>
											<CatalogCover entry={entry} />
											<strong>{entry.name}</strong>
											<span>{entry.description}</span>
										</button>
									))}
							</div>
						)}
						{lastPage > 0 && (
							<nav
								className="studio-catalog-pagination"
								aria-label="Páginas do catálogo"
							>
								<Button
									type="button"
									size="touch"
									variant="outline"
									disabled={currentPage === 0}
									onClick={() => setPage(currentPage - 1)}
								>
									Anterior
								</Button>
								<span>
									{currentPage + 1} de {lastPage + 1}
								</span>
								<Button
									type="button"
									size="touch"
									variant="outline"
									disabled={currentPage === lastPage}
									onClick={() => setPage(currentPage + 1)}
								>
									Próxima
								</Button>
							</nav>
						)}
					</>
				) : (
					<div className="studio-saved">
						<h3>Mapas neste navegador</h3>
						{maps.length ? (
							<div>
								{maps.map((map) => (
									<button
										type="button"
										key={map.id}
										onClick={() => onOpen(map)}
									>
										<MapIcon size={16} />
										<span>{map.name}</span>
										{map.id === current && <small>Aberto</small>}
									</button>
								))}
							</div>
						) : (
							<p className="studio-catalog-empty">
								Abra um local pronto para começar sua coleção.
							</p>
						)}
					</div>
				)}
			</DialogContent>
		</Dialog>
	);
}

function CatalogCover({ entry }: { entry: (typeof MAP_CATALOG)[number] }) {
	const map = useMemo(() => (entry.art ? undefined : entry.build?.()), [entry]);
	return (
		<div className="studio-template-cover">
			{entry.art ? (
				<img src={entry.cover ?? entry.art} alt="" loading="lazy" />
			) : (
				map && <MapThumbnail map={map} />
			)}
			{entry.resolution && (
				<span className="studio-cover-detail">
					{entry.resolution.join(" × ")}
				</span>
			)}
		</div>
	);
}

const assetGroups = ASSET_COLLECTIONS.map((name) => ({
	name,
	assets: ASSETS.filter((asset) => asset.collection === name),
}));
const ASSET_PAGE_SIZE = 24;

export function AssetLibrary({
	onPick,
	picked,
	guided,
}: {
	onPick: (asset: (typeof ASSETS)[number]) => void;
	picked: string | null;
	guided?: boolean;
}) {
	const titleId = useId();
	const titleRef = useRef<HTMLHeadingElement>(null);
	const focusTitle = useRef(false);
	const [collection, setCollection] = useState<AssetCollection>();
	const [query, setQuery] = useState("");
	const [limit, setLimit] = useState(ASSET_PAGE_SIZE);
	const search = searchText(useDeferredValue(query).trim());
	const groups = useMemo(
		() =>
			assetGroups
				.filter(({ name }) => !collection || collection === name)
				.map(({ name, assets }) => ({
					name,
					assets: assets.filter((asset) =>
						searchText(`${asset.name} ${name}`).includes(search),
					),
				}))
				.filter(({ assets }) => assets.length > 0),
		[collection, search],
	);
	const resultCount = groups.reduce(
		(count, { assets }) => count + assets.length,
		0,
	);
	const showCollections = !collection && !search && !guided;
	const visibleAssets = new Set(
		groups
			.flatMap(({ assets }) => assets)
			.slice(0, limit)
			.map(({ id }) => id),
	);

	useLayoutEffect(() => {
		if (!focusTitle.current) return;
		focusTitle.current = false;
		titleRef.current?.focus();
	});

	function openCollection(next?: AssetCollection) {
		focusTitle.current = true;
		setCollection(next);
		setLimit(ASSET_PAGE_SIZE);
	}

	return (
		<section className="studio-shelf" aria-labelledby={titleId}>
			{collection && (
				<Button
					type="button"
					size="touch"
					variant="ghost"
					className="-ml-2 px-2"
					onClick={() => openCollection()}
				>
					Voltar às coleções
				</Button>
			)}
			<div className="studio-inspector-title">
				<h3 id={titleId} ref={titleRef} tabIndex={-1}>
					{collection ?? "Coleções de objetos"}
				</h3>
			</div>
			<div className="studio-asset-filters">
				<div className="studio-catalog-search">
					<Search size={17} aria-hidden="true" />
					<Input
						className="min-h-[44px] ps-10"
						type="search"
						aria-label="Buscar objetos"
						data-guide-highlight={
							guided && !resultCount ? "control" : undefined
						}
						placeholder={
							collection ? `Buscar em ${collection}` : "Busque um objeto…"
						}
						value={query}
						onChange={(event) => {
							setQuery(event.target.value);
							setLimit(ASSET_PAGE_SIZE);
						}}
					/>
				</div>
			</div>
			{showCollections ? (
				<ul className="grid min-w-0 gap-2">
					{assetGroups.map(({ name, assets }) => (
						<li key={name}>
							<button
								type="button"
								aria-label={`Abrir coleção ${name}, ${assets.length} objetos`}
								className="flex min-h-14 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-border/70 bg-card px-3 py-2 text-left text-foreground transition-colors duration-150 select-none focus-visible:ring-2 focus-visible:ring-primary [@media(hover:hover)]:hover:border-primary/60 active:scale-[0.98]"
								onClick={() => openCollection(name)}
							>
								<span className="grid min-w-0 gap-0.5">
									<span className="break-words text-sm font-medium">
										{name}
									</span>
									<span className="text-xs text-muted-foreground tabular-nums">
										{assets.length} objetos
									</span>
								</span>
								<span aria-hidden className="flex shrink-0 items-center gap-1">
									{assets.slice(0, 2).map(({ id }) => (
										<img
											key={id}
											src={objectArt(id)}
											alt=""
											loading="lazy"
											decoding="async"
											className="pointer-events-none h-10 w-9 object-contain"
										/>
									))}
								</span>
							</button>
						</li>
					))}
				</ul>
			) : (
				<>
					<output className="studio-asset-result">
						{resultCount} {resultCount === 1 ? "objeto" : "objetos"}
					</output>
					{groups.map(({ name, assets }) => {
						const visible = assets.filter(({ id }) => visibleAssets.has(id));
						if (!visible.length) return null;
						const groupTitle = `${titleId}-${assetGroups.findIndex((group) => group.name === name)}`;
						return (
							<section
								key={name}
								aria-labelledby={collection ? titleId : groupTitle}
								className="mb-3"
							>
								{!collection && (
									<h4
										id={groupTitle}
										className="mb-1.5 text-xs font-medium text-muted-foreground"
									>
										{name}
									</h4>
								)}
								<div className="studio-asset-grid">
									{visible.map((asset) => (
										<button
											type="button"
											key={asset.id}
											aria-pressed={picked === asset.id}
											data-guide-highlight={
												guided && asset.id === groups[0]?.assets[0]?.id
													? "control"
													: undefined
											}
											data-guide-cue="Escolha uma peça da biblioteca. Você também pode buscar por nome ou coleção."
											onClick={() => onPick(asset)}
											className="studio-asset focus-visible:ring-2 focus-visible:ring-primary"
										>
											<img
												className="studio-asset-image"
												src={objectArt(asset.id)}
												alt=""
												loading="lazy"
												decoding="async"
											/>
											<span>{asset.name}</span>
										</button>
									))}
								</div>
							</section>
						);
					})}
					{!resultCount && (
						<p className="studio-catalog-empty">
							{collection
								? "Nenhum objeto encontrado nesta coleção."
								: "Nenhum objeto encontrado."}
						</p>
					)}
					{resultCount > limit && (
						<Button
							type="button"
							size="touch"
							variant="outline"
							className="w-full"
							onClick={() => setLimit((current) => current + ASSET_PAGE_SIZE)}
						>
							Mostrar mais objetos
						</Button>
					)}
				</>
			)}
		</section>
	);
}

export type ItemUpdate = {
	size?: number;
	angle?: number;
	intensity?: number;
	lightLevel?: SceneEffect["lightLevel"];
	lightRadiusCells?: number;
	playerToggle?: boolean;
	speed?: number;
	layer?: Layer;
	audience?: "everyone" | "gm";
	name?: string;
};
const lanternLevels = [
	{ value: "bright", label: "Luz plena" },
	{ value: "dim", label: "Penumbra" },
	{ value: "dark", label: "Apagada" },
] as const;
const ordering: Layer[] = ["overhead", "objects", "ground"];

export function StudioInspector({
	panel,
	guide,
	setPanel,
	map,
	selected,
	setSelected,
	setLayer,
	openEffects,
	clueAction,
	update,
	onRemove,
	onAsset,
	picked,
}: {
	panel: "layers" | "assets";
	guide?: "layers" | "objects";
	setPanel: (value: "layers" | "assets") => void;
	map: StudioMap;
	selected: string | null;
	setSelected: (id: string) => void;
	setLayer: (layer: Layer) => void;
	openEffects: () => void;
	clueAction?: { label: string; onClick: () => void };
	update: (id: string, patch: ItemUpdate) => void;
	onRemove: (id: string) => void;
	onAsset: (asset: (typeof ASSETS)[number]) => void;
	picked: string | null;
}) {
	const elements: (MapProp | SceneEffect)[] = [...map.effects, ...map.props];
	const element = elements.find((item) => item.id === selected);
	const target = !element && guide === "layers" ? elements[0]?.id : undefined;
	return (
		<aside className="studio-inspector" aria-label="Controles da cena">
			<div className="studio-pane-tabs">
				<button
					type="button"
					aria-pressed={panel === "layers"}
					data-guide-highlight={
						guide === "layers" && panel !== "layers" ? "control" : undefined
					}
					onClick={() => setPanel("layers")}
				>
					<Layers3 size={16} /> Camadas
				</button>
				<button
					type="button"
					aria-pressed={panel === "assets"}
					onClick={() => setPanel("assets")}
				>
					<Box size={16} /> Biblioteca
				</button>
			</div>
			{panel === "assets" ? (
				<AssetLibrary
					onPick={onAsset}
					picked={picked}
					guided={guide === "objects"}
				/>
			) : (
				<>
					<div className="studio-layers">
						{ordering.map((layer) => {
							const members = elements.filter((item) => item.layer === layer);
							return (
								<section key={layer} className="studio-layer">
									<div className="studio-layer-heading">
										<h3>{LAYERS[layer]}</h3>
										<button
											type="button"
											className="studio-icon"
											aria-label={`Exibir camada ${LAYERS[layer]}`}
											aria-pressed={map.layers[layer]}
											onClick={() => setLayer(layer)}
										>
											{map.layers[layer] ? (
												<Eye size={16} />
											) : (
												<EyeOff size={16} />
											)}
										</button>
									</div>
									{members.map((item) => {
										const Icon =
											"kind" in item
												? (EFFECT_CHOICES.find(({ id }) => id === item.kind)
														?.Icon ?? Plus)
												: Box;
										return (
											<button
												type="button"
												key={item.id}
												className="studio-layer-item"
												aria-pressed={selected === item.id}
												data-guide-highlight={
													target === item.id ? "control" : undefined
												}
												onClick={() => setSelected(item.id)}
											>
												<Icon size={16} />
												<span>{item.name}</span>
												{item.audience === "gm" && <small>Mestre</small>}
												{"kind" in item &&
													item.kind === "lantern" &&
													item.lightLevel === "dark" && <small>Apagada</small>}
											</button>
										);
									})}
									{layer === "ground" && (
										<div className="studio-base-row">
											<MapIcon size={15} />{" "}
											{map.background ? "Imagem base" : "Terreno desenhado"}
										</div>
									)}
								</section>
							);
						})}
					</div>
					{element ? (
						<ElementControls
							key={element.id}
							element={element}
							guided={guide === "layers"}
							clueAction={clueAction}
							update={update}
							onRemove={onRemove}
						/>
					) : (
						<div className="studio-inspector-empty">
							<p>
								Selecione um objeto ou efeito para ajustar suas propriedades.
							</p>
							<Button
								type="button"
								variant="outline"
								size="touch"
								onClick={openEffects}
							>
								<Plus /> Adicionar efeito
							</Button>
						</div>
					)}
				</>
			)}
		</aside>
	);
}

function ElementControls({
	element,
	guided,
	clueAction,
	update,
	onRemove,
}: {
	element: SceneEffect | MapProp;
	guided?: boolean;
	clueAction?: { label: string; onClick: () => void };
	update: (id: string, patch: ItemUpdate) => void;
	onRemove: (id: string) => void;
}) {
	const isEffect = "kind" in element;
	const layerLabelId = useId();
	const lightLevelLabelId = useId();
	const playerToggleLabelId = useId();
	const secretLabelId = useId();
	const layers = ordering.filter((layer) => isEffect || layer !== "ground");
	return (
		<section className="studio-element-controls">
			<div className="studio-inspector-title">
				<h3>{element.name}</h3>
			</div>
			<p>{isEffect ? EFFECTS[element.kind].label : "Objeto do mapa"}</p>
			{clueAction && (
				<Button
					type="button"
					size="touch"
					variant="outline"
					onClick={clueAction.onClick}
				>
					{clueAction.label}
				</Button>
			)}
			{isEffect ? (
				<>
					{element.kind === "lantern" && (
						<>
							<div className="grid gap-1">
								<span id={lightLevelLabelId} className="text-sm font-medium">
									Estado da luz
								</span>
								<SelectRoot<NonNullable<SceneEffect["lightLevel"]>>
									items={lanternLevels}
									value={studioLanternLevel(element)}
									onValueChange={(lightLevel) => {
										if (lightLevel) update(element.id, { lightLevel });
									}}
								>
									<SelectTrigger
										aria-labelledby={lightLevelLabelId}
										className="min-h-[44px] w-full"
									>
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="bright">Luz plena</SelectItem>
										<SelectItem value="dim">Penumbra</SelectItem>
										<SelectItem value="dark">Apagada</SelectItem>
									</SelectContent>
								</SelectRoot>
							</div>
							<Range
								label="Alcance"
								value={studioLanternRadiusInCells(element)}
								min={1}
								max={STUDIO_LANTERN_MAX_CELLS}
								step={0.25}
								suffix=" casas"
								onChange={(lightRadiusCells) =>
									update(element.id, { lightRadiusCells })
								}
							/>
							<label
								htmlFor={`${playerToggleLabelId}-control`}
								className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm"
							>
								<Checkbox
									id={`${playerToggleLabelId}-control`}
									aria-labelledby={playerToggleLabelId}
									checked={element.playerToggle === true}
									onCheckedChange={(playerToggle) =>
										update(element.id, { playerToggle })
									}
								/>
								<span id={playerToggleLabelId}>
									Jogadores podem acender e apagar
								</span>
							</label>
						</>
					)}
					<Range
						label={
							element.kind === "lantern"
								? "Intensidade na planta"
								: "Intensidade"
						}
						value={element.intensity}
						max={100}
						step={5}
						suffix="%"
						onChange={(intensity) => update(element.id, { intensity })}
					/>
					<Range
						label={
							element.kind === "lantern" ? "Oscilação na planta" : "Velocidade"
						}
						value={element.speed}
						max={100}
						step={5}
						suffix="%"
						onChange={(speed) => update(element.id, { speed })}
					/>
				</>
			) : (
				<>
					<Range
						label="Tamanho"
						value={element.size}
						min={0.5}
						max={7}
						step={0.1}
						suffix=" casas"
						onChange={(size) => update(element.id, { size })}
					/>
					<Range
						label="Rotação"
						value={element.angle}
						max={360}
						step={15}
						suffix="°"
						onChange={(angle) => update(element.id, { angle })}
					/>
				</>
			)}
			<details
				className="studio-extra"
				data-guide-options={guided || undefined}
			>
				<summary>
					Mais opções <ChevronDown size={16} />
				</summary>
				<div className="studio-layer-select">
					<span id={layerLabelId}>Camada</span>
					<SelectRoot<Layer>
						value={element.layer}
						items={layers.map((layer) => ({
							value: layer,
							label: LAYERS[layer],
						}))}
						onValueChange={(layer) => {
							if (layer) update(element.id, { layer });
						}}
					>
						<SelectTrigger
							aria-labelledby={layerLabelId}
							className="min-h-[44px]"
						>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{layers.map((layer) => (
								<SelectItem key={layer} value={layer}>
									{LAYERS[layer]}
								</SelectItem>
							))}
						</SelectContent>
					</SelectRoot>
				</div>
				{/* biome-ignore lint/a11y/noLabelWithoutControl: o Checkbox compartilhado é o controle deste rótulo. */}
				<label className="studio-secret">
					<Checkbox
						aria-labelledby={secretLabelId}
						checked={element.audience === "gm"}
						onCheckedChange={(checked) =>
							update(element.id, { audience: checked ? "gm" : "everyone" })
						}
					/>
					<span id={secretLabelId}>Só o mestre vê</span>
				</label>
			</details>
			<Button
				type="button"
				variant="ghost"
				size="touch"
				onClick={() => onRemove(element.id)}
			>
				<Trash2 /> Remover
			</Button>
		</section>
	);
}

function Range({
	label,
	value,
	max,
	min = 0,
	step,
	suffix,
	onChange,
}: {
	label: string;
	value: number;
	max: number;
	min?: number;
	step: number;
	suffix: string;
	onChange: (value: number) => void;
}) {
	return (
		<div className="studio-range">
			<span>
				{label}
				<small>
					{value}
					{suffix}
				</small>
			</span>
			<Slider
				thumbLabel={label}
				min={min}
				max={max}
				step={step}
				value={value}
				onValueChange={onChange}
			/>
		</div>
	);
}

export function EffectsDialog({
	open,
	guided,
	setOpen,
	onPick,
}: {
	open: boolean;
	guided?: boolean;
	setOpen: (open: boolean) => void;
	onPick: (effect: EffectKind) => void;
}) {
	const suggestedEffect = useRef<HTMLButtonElement>(null);
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogContent
				className="studio-effect-dialog sm:max-w-xl"
				closeButtonSize="icon-touch"
				initialFocus={guided ? suggestedEffect : undefined}
			>
				<DialogHeader>
					<DialogTitle>Adicionar efeito</DialogTitle>
					<DialogDescription>
						{guided
							? "Tutorial · Experimente a Bruma em destaque ou escolha outro efeito. A próxima instrução aparece no mapa."
							: "Escolha o efeito e indique onde ele aparece no mapa."}
					</DialogDescription>
				</DialogHeader>
				<div className="studio-effect-choices">
					{EFFECT_CHOICES.map(({ id, Icon, why }) => (
						<button
							type="button"
							key={id}
							ref={guided && id === "mist" ? suggestedEffect : undefined}
							data-guide-highlight={
								guided && id === "mist" ? "control" : undefined
							}
							onClick={() => onPick(id)}
						>
							<span data-effect={id}>
								<Icon size={21} />
							</span>
							<div>
								<strong>{EFFECTS[id].label}</strong>
								<p>{why}</p>
							</div>
						</button>
					))}
				</div>
			</DialogContent>
		</Dialog>
	);
}

const interiorOptions = (
	Object.keys(STUDIO_INTERIORS) as StudioInteriorKind[]
).map((kind) => ({
	kind,
	value: `interior:${kind}`,
	label: STUDIO_INTERIORS[kind].label,
}));

export function DoorDialog({
	open,
	guided,
	door,
	setOpen,
	maps,
	catalogId,
	onReposition,
	onGenerate,
	onSubmit,
}: {
	open: boolean;
	guided?: boolean;
	door?: MapDoor;
	setOpen: (open: boolean) => void;
	maps: StudioMap[];
	catalogId?: string;
	onReposition?: () => void;
	onGenerate?: (
		kind: StudioInteriorKind,
		name: string,
		playerVisible: boolean,
	) => void;
	onSubmit: (
		label: string,
		target: MapDoor["target"],
		playerVisible: boolean,
	) => void;
}) {
	const destinationLabelId = useId();
	const destinationTrigger = useRef<HTMLButtonElement>(null);
	const doorNameId = useId();
	const visibilityId = useId();
	const [choice, setChoice] = useState<string>();
	const [playerVisibility, setPlayerVisibility] = useState<boolean>();
	const playerVisible = playerVisibility ?? door?.playerVisible === true;
	const generative = !guided && !door && onGenerate ? interiorOptions : [];
	const generating = generative.some(({ value }) => value === choice);
	const groups = [
		{ label: "Gerar interior", items: generative },
		{
			label: "Meus mapas",
			items: maps.map(({ id, name }) => ({ value: `map:${id}`, label: name })),
		},
		{
			label: "Locais prontos",
			items: MAP_CATALOG.filter(({ id }) => id !== catalogId).map(
				({ id, name }) => ({ value: `catalog:${id}`, label: name }),
			),
		},
	];
	const destinations = groups.flatMap(({ items }) => items);
	const target = door?.target;
	const initialDestination = target
		? "mapId" in target
			? `map:${target.mapId}`
			: `catalog:${target.template}`
		: undefined;
	const selectedDestination = choice ?? initialDestination ?? null;
	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next) {
					setChoice(undefined);
					setPlayerVisibility(undefined);
				}
				setOpen(next);
			}}
		>
			<DialogContent
				className="studio-door-dialog"
				closeButtonSize="icon-touch"
				data-guide-door={guided || undefined}
				initialFocus={guided ? destinationTrigger : undefined}
			>
				<DialogHeader>
					<DialogTitle>{door ? "Editar acesso" : "Vincular local"}</DialogTitle>
					<DialogDescription>
						{guided
							? "Tutorial · Escolha o mapa que a porta vai abrir e confirme em Criar entrada."
							: door
								? "Edite o nome, o destino ou a posição do acesso."
								: "A entrada marcada abrirá outro mapa, como o interior de uma casa."}
					</DialogDescription>
				</DialogHeader>
				<form
					onSubmit={(event) => {
						event.preventDefault();
						const data = new FormData(event.currentTarget);
						const value = selectedDestination;
						const destination = maps.find(({ id }) => value === `map:${id}`);
						const template = MAP_CATALOG.find(
							({ id }) => value === `catalog:${id}`,
						);
						const name = String(data.get("entrada") ?? "").trim();
						const label = name || destination?.name || template?.name;
						setPlayerVisibility(undefined);
						const interior = generative.find((item) => item.value === value);
						if (interior && onGenerate) {
							onGenerate(interior.kind, name, playerVisible);
							setChoice(undefined);
							return;
						}
						setChoice(undefined);
						if (label && destination)
							onSubmit(label, { mapId: destination.id }, playerVisible);
						else if (label && template)
							onSubmit(label, { template: template.id }, playerVisible);
					}}
				>
					<label htmlFor={doorNameId} className="studio-door-field">
						{generating
							? "Nome do interior (opcional)"
							: "Nome da entrada (opcional)"}
						<Input
							className="min-h-[44px]"
							name="entrada"
							id={doorNameId}
							maxLength={80}
							defaultValue={door?.label}
							placeholder={
								generating ? "Ex.: Casa da boticária" : "Ex.: Porta da frente"
							}
						/>
					</label>
					<div className="studio-door-field">
						<span id={destinationLabelId}>Mapa de destino</span>
						<SelectRoot
							name="destino"
							value={selectedDestination}
							onValueChange={(value: string | null) =>
								setChoice(value ?? undefined)
							}
							required
							items={destinations}
						>
							<SelectTrigger
								aria-labelledby={destinationLabelId}
								data-guide-destination
								ref={destinationTrigger}
								className="min-h-[44px]"
							>
								<SelectValue>
									{(value: string | null) =>
										destinations.find((item) => item.value === value)
											?.label || (
											<span className="text-muted-foreground">
												Escolha um mapa
											</span>
										)
									}
								</SelectValue>
							</SelectTrigger>
							<SelectContent>
								{groups
									.filter(({ items }) => items.length > 0)
									.map(({ label, items }) => (
										<SelectGroup key={label}>
											<SelectGroupLabel>{label}</SelectGroupLabel>
											{items.map((item) => (
												<SelectItem key={item.value} value={item.value}>
													{item.label}
												</SelectItem>
											))}
										</SelectGroup>
									))}
							</SelectContent>
						</SelectRoot>
					</div>
					{generating && (
						<p className="text-sm text-muted-foreground">
							O interior vem mobiliado e com uma passagem de volta para este
							mapa.
						</p>
					)}
					{!guided && (
						<label
							id={`${visibilityId}-label`}
							htmlFor={visibilityId}
							className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm"
						>
							<Checkbox
								id={visibilityId}
								aria-labelledby={`${visibilityId}-label`}
								checked={playerVisible}
								onCheckedChange={setPlayerVisibility}
							/>
							Mostrar a passagem aos jogadores próximos
						</label>
					)}

					<div className="flex flex-wrap justify-end gap-2">
						{onReposition && (
							<Button
								type="button"
								variant="outline"
								size="touch"
								onClick={onReposition}
							>
								Reposicionar no mapa
							</Button>
						)}
						<Button type="submit" size="touch" data-guide-confirm>
							{door
								? "Salvar acesso"
								: generating
									? "Criar interior e entrada"
									: "Criar entrada"}
						</Button>
					</div>
				</form>
			</DialogContent>
		</Dialog>
	);
}
