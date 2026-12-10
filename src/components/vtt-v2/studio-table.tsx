import {
	Box,
	BrickWall,
	Dice5,
	DoorOpen,
	Eraser,
	FileUp,
	Grid2X2,
	Layers3,
	Minus,
	Plus,
	ScrollText,
	Shield,
	Swords,
} from "lucide-react";
import {
	type ChangeEvent,
	type FormEvent,
	lazy,
	Suspense,
	useCallback,
	useId,
	useRef,
	useState,
} from "react";
import type { AnimatedDie } from "@/components/dice-roll-overlay";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DICE_FORMULA_MAX_LENGTH } from "@/lib/vtt/dice";
import { hitTestWall, type WallPoint } from "@/lib/vtt/walls";
import { StudioTableBoard } from "./studio-table-board";
import {
	createImportedTable,
	createTowerTable,
	rollStudioDice,
	studioDieForAnimation,
	tableMoveIssue,
	tableWall,
} from "./studio-table-model";

const StudioTable3D = lazy(() => import("./studio-table-3d"));
const StudioDice = lazy(async () => ({
	default: (await import("@/components/dice-roll-overlay")).DiceRollOverlay,
}));

function ignoreAnimatedFace() {}
const tools = [
	{ id: "wall", Icon: BrickWall, label: "Parede" },
	{ id: "door", Icon: DoorOpen, label: "Porta" },
	{ id: "erase", Icon: Eraser, label: "Apagar" },
] as const;
type Tool = (typeof tools)[number]["id"];
type Roll = ReturnType<typeof rollStudioDice> & { id: number };

function readMap(file: File) {
	return new Promise<string>((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () =>
			typeof reader.result === "string"
				? resolve(reader.result)
				: reject(reader.error);
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(file);
	});
}

export default function StudioTable({
	loadStudioMap,
}: {
	loadStudioMap: () => Promise<{
		image: string;
		title: string;
		width: number;
		height: number;
		columns: number;
	}>;
}) {
	const [scene, setScene] = useState(createTowerTable);
	const [mode, setMode] = useState<"play" | "build">("play");
	const [view, setView] = useState<"plan" | "three">("plan");
	const [tool, setTool] = useState<Tool>("wall");
	const [start, setStart] = useState<WallPoint | null>(null);
	const [grid, setGrid] = useState(false);
	const [zoom, setZoom] = useState(1);
	const [selected, setSelected] = useState("scout");
	const [notice, setNotice] = useState("");
	const [formula, setFormula] = useState("1d20");
	const [rollError, setRollError] = useState("");
	const [rolls, setRolls] = useState<Roll[]>([]);
	const [animation, setAnimation] = useState<{
		die: AnimatedDie;
		result: Roll;
	} | null>(null);
	const [card, setCard] = useState(false);
	const [imported, setImported] = useState(false);
	const upload = useRef<HTMLInputElement>(null);
	const importVersion = useRef(0);
	const rollId = useRef(0);
	const formulaId = useId();
	const token = scene.tokens.find(({ id }) => id === selected);

	function chooseMode(next: "play" | "build") {
		setMode(next);
		if (next === "build") setView("plan");
		setStart(null);
		setNotice("");
	}

	function chooseToken(id: string) {
		setSelected(id);
		setNotice("");
	}

	function moveToken(id: string, point: WallPoint) {
		const item = scene.tokens.find((entry) => entry.id === id);
		if (!item) return;
		const issue = tableMoveIssue(scene, item.point, point);
		setNotice(issue ?? "");
		if (issue) return;
		setScene((current) => ({
			...current,
			tokens: current.tokens.map((entry) =>
				entry.id === id ? { ...entry, point } : entry,
			),
		}));
	}

	function flipDoor(id: string) {
		setScene((current) => ({
			...current,
			walls: current.walls.map((wall) =>
				wall.id === id ? { ...wall, isOpen: !wall.isOpen } : wall,
			),
		}));
		setNotice("");
	}

	function mapPoint(point: WallPoint) {
		if (mode === "play") {
			moveToken(selected, point);
			return;
		}
		if (tool === "erase") {
			const id = hitTestWall(scene.walls, point, Math.max(8, scene.cell / 2));
			if (id)
				setScene((current) => ({
					...current,
					walls: current.walls.filter((wall) => wall.id !== id),
				}));
			setNotice(id ? "Segmento removido." : "Toque em uma parede ou porta.");
			return;
		}
		if (!start) {
			setStart(point);
			setNotice("Marque a outra extremidade.");
			return;
		}
		if (Math.hypot(point.x - start.x, point.y - start.y) < 5) {
			setNotice("Marque um ponto mais distante.");
			return;
		}
		const wall = tableWall(crypto.randomUUID(), tool, start, point);
		setScene((current) => ({ ...current, walls: [...current.walls, wall] }));
		setStart(null);
		setNotice(tool === "wall" ? "Parede adicionada." : "Porta adicionada.");
	}

	function addToken() {
		const number = scene.tokens.length + 1;
		const id = crypto.randomUUID();
		const anchor = token?.point ?? scene.tokens[0].point;
		const candidate = { x: anchor.x - scene.cell, y: anchor.y };
		const point = tableMoveIssue(scene, anchor, candidate) ? anchor : candidate;
		setScene((current) => ({
			...current,
			tokens: [...current.tokens, { id, name: `Explorador ${number}`, point }],
		}));
		chooseToken(id);
	}

	const finishAnimation = useCallback(() => {
		if (!animation) return;
		const result = animation.result;
		setRolls((current) =>
			current.some(({ id }) => id === result.id)
				? current
				: [result, ...current].slice(0, 8),
		);
		setAnimation(null);
	}, [animation]);

	function roll(value: string) {
		if (animation) return;
		try {
			const result = { ...rollStudioDice(value), id: ++rollId.current };
			setRollError("");
			const die = studioDieForAnimation(result);
			if (die && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
				setAnimation({ die, result });
			} else {
				setRolls((current) => [result, ...current].slice(0, 8));
			}
		} catch (error) {
			setRollError(
				error instanceof Error
					? error.message
					: "Não foi possível rolar os dados.",
			);
		}
	}

	function submitRoll(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		roll(formula);
	}

	function activatePlan(next: ReturnType<typeof createImportedTable>) {
		setScene(next);
		setImported(true);
		setZoom(1);
		setSelected("scout");
		setCard(false);
		chooseMode("build");
		setNotice("Planta carregada. Marque uma parede ou porta para começar.");
	}

	async function loadCurrent() {
		const version = ++importVersion.current;
		setNotice("Preparando o mapa do Studio…");
		try {
			const plan = await loadStudioMap();
			if (version !== importVersion.current) return;
			const next = createImportedTable(
				plan.image,
				plan.title,
				plan.width,
				plan.height,
			);
			activatePlan({
				...next,
				title: plan.title,
				cell: next.width / plan.columns,
			});
		} catch {
			if (version === importVersion.current)
				setNotice("Não foi possível preparar o mapa do Studio.");
		}
	}

	async function importMap(event: ChangeEvent<HTMLInputElement>) {
		const file = event.currentTarget.files?.[0];
		event.currentTarget.value = "";
		if (!file) return;
		const version = ++importVersion.current;
		if (
			!["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
			file.size > 12 * 1024 * 1024
		) {
			setNotice("Escolha um JPG, PNG ou WebP de até 12 MB.");
			return;
		}
		setNotice("Abrindo a planta…");
		try {
			const url = await readMap(file);
			const image = new Image();
			image.src = url;
			await image.decode();
			if (version !== importVersion.current) return;
			const aspect = image.naturalWidth / image.naturalHeight;
			if (
				aspect < 0.15 ||
				aspect > 7 ||
				Math.max(image.naturalWidth, image.naturalHeight) > 8192
			) {
				setNotice(
					"Escolha uma planta de até 8.192 pixels por lado, com proporção entre 1:7 e 7:1.",
				);
				return;
			}
			activatePlan(
				createImportedTable(
					url,
					file.name,
					image.naturalWidth,
					image.naturalHeight,
				),
			);
		} catch {
			if (version === importVersion.current)
				setNotice("Não foi possível abrir a imagem.");
		}
	}

	return (
		<div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_17.5rem]">
			<section aria-label="Editor e tabuleiro" className="min-w-0 space-y-3">
				<div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-card p-2">
					<fieldset aria-label="Modo da mesa" className="flex flex-wrap gap-1">
						<Button
							type="button"
							size="touch"
							variant={mode === "play" ? "secondary" : "ghost"}
							aria-pressed={mode === "play"}
							onClick={() => chooseMode("play")}
						>
							<Swords /> Jogar
						</Button>
						<Button
							type="button"
							size="touch"
							variant={mode === "build" ? "secondary" : "ghost"}
							aria-pressed={mode === "build"}
							onClick={() => chooseMode("build")}
						>
							<Layers3 /> Preparar
						</Button>
					</fieldset>
					<fieldset
						aria-label="Vista do mapa"
						className="ml-auto flex flex-wrap gap-1"
					>
						<Button
							type="button"
							size="touch"
							variant={view === "plan" ? "secondary" : "ghost"}
							aria-pressed={view === "plan"}
							onClick={() => setView("plan")}
						>
							<Grid2X2 /> Planta
						</Button>
						<Button
							type="button"
							size="touch"
							variant={view === "three" ? "secondary" : "ghost"}
							aria-pressed={view === "three"}
							onClick={() => {
								setView("three");
								setStart(null);
								setNotice("");
							}}
						>
							<Box /> Vista 3D
						</Button>
						{view === "plan" && (
							<>
								<Button
									type="button"
									size="icon-touch"
									variant="ghost"
									aria-label="Afastar a planta"
									disabled={zoom <= 1}
									onClick={() =>
										setZoom((current) => Math.max(1, current - 0.5))
									}
								>
									<Minus />
								</Button>
								<Button
									type="button"
									size="icon-touch"
									variant="ghost"
									aria-label="Aproximar a planta"
									disabled={zoom >= 2}
									onClick={() =>
										setZoom((current) => Math.min(2, current + 0.5))
									}
								>
									<Plus />
								</Button>
							</>
						)}
					</fieldset>
				</div>

				<header className="flex flex-wrap items-end justify-between gap-2 px-0.5">
					<div className="min-w-0">
						<h3 className="break-words font-display text-lg font-semibold text-foreground">
							{scene.title}
						</h3>
						<p className="text-xs text-muted-foreground">
							{imported
								? "Planta importada neste navegador"
								: "The Night Blade · Planta de Chris Wilson (CC0)"}
						</p>
					</div>
					{mode === "build" && (
						<div className="flex flex-wrap gap-1.5">
							<input
								type="file"
								ref={upload}
								accept="image/png,image/jpeg,image/webp"
								className="hidden"
								onChange={(event) => void importMap(event)}
							/>
							<Button
								type="button"
								size="touch"
								variant="outline"
								onClick={() => upload.current?.click()}
							>
								<FileUp /> Importar planta
							</Button>
							<Button
								type="button"
								size="touch"
								variant="ghost"
								onClick={() => void loadCurrent()}
							>
								<Layers3 /> Usar mapa do Studio
							</Button>
						</div>
					)}
				</header>

				{mode === "build" && view === "plan" && (
					<div className="flex flex-wrap items-center gap-1.5">
						{tools.map(({ id, Icon, label }) => (
							<Button
								key={id}
								type="button"
								size="touch"
								variant={id === tool ? "secondary" : "ghost"}
								aria-pressed={id === tool}
								onClick={() => {
									setTool(id);
									setStart(null);
									setNotice("");
								}}
							>
								<Icon /> {label}
							</Button>
						))}
						<Button
							type="button"
							size="touch"
							variant="ghost"
							aria-pressed={grid}
							onClick={() => setGrid(!grid)}
						>
							<Grid2X2 /> Grade
						</Button>
						{grid && (
							<>
								<Button
									type="button"
									size="touch"
									variant="outline"
									aria-label="Reduzir tamanho da grade"
									onClick={() =>
										setScene((current) => ({
											...current,
											cell: Math.max(8, current.cell - 2),
										}))
									}
								>
									−
								</Button>
								<Button
									type="button"
									size="touch"
									variant="outline"
									aria-label="Aumentar tamanho da grade"
									onClick={() =>
										setScene((current) => ({
											...current,
											cell: Math.min(current.width / 2, current.cell + 2),
										}))
									}
								>
									+
								</Button>
							</>
						)}
					</div>
				)}

				<div className="relative">
					{view === "plan" ? (
						<StudioTableBoard
							scene={scene}
							tool={mode === "build" ? tool : null}
							selected={selected}
							marker={start}
							grid={grid}
							zoom={zoom}
							onMapPoint={mapPoint}
							onDoor={flipDoor}
							onToken={chooseToken}
							onMove={moveToken}
						/>
					) : (
						<Suspense
							fallback={
								<output className="grid min-h-48 place-items-center text-muted-foreground">
									Preparando a vista 3D…
								</output>
							}
						>
							<StudioTable3D scene={scene} />
						</Suspense>
					)}
					{animation && (
						<Suspense
							fallback={
								<div className="absolute inset-0 z-10 grid place-items-center rounded-xl bg-background/85">
									<Button type="button" onClick={finishAnimation}>
										Mostrar resultado
									</Button>
								</div>
							}
						>
							<StudioDice
								key={animation.result.id}
								open
								presentation="table"
								attributeLabel={animation.result.formula}
								diceType={animation.die}
								result={animation.result.values[0]}
								modifier={animation.result.modifier}
								onComplete={ignoreAnimatedFace}
								onClose={finishAnimation}
							/>
						</Suspense>
					)}
				</div>

				<div className="min-h-6 px-0.5 text-sm text-muted-foreground">
					{notice ? (
						<output>{notice}</output>
					) : view === "three" ? (
						<p>
							Arraste para girar. Volte à planta para mover tokens ou editar
							paredes.
						</p>
					) : mode === "build" ? (
						<p>
							{tool === "erase"
								? "Toque em um segmento para removê-lo."
								: "Marque duas extremidades na planta."}
						</p>
					) : (
						<p>
							Arraste o token ou toque no destino. Use as setas com o token em
							foco.
						</p>
					)}
				</div>
			</section>

			<aside
				aria-label="Ações e histórico"
				className="min-w-0 space-y-4 rounded-xl border border-border/70 bg-card p-3 sm:p-4"
			>
				<section className="space-y-2" aria-label="Tokens da cena">
					<div className="flex flex-wrap items-center justify-between gap-1">
						<h3 className="flex items-center gap-2 font-semibold">
							<Shield size={16} /> Tokens
						</h3>
						<Button
							type="button"
							size="icon-touch"
							variant="ghost"
							aria-label="Adicionar token"
							onClick={addToken}
						>
							<Plus />
						</Button>
					</div>
					<div className="flex flex-wrap gap-1.5">
						{scene.tokens.map(({ id, name }) => (
							<Button
								key={id}
								type="button"
								size="touch"
								variant={selected === id ? "secondary" : "outline"}
								aria-pressed={selected === id}
								onClick={() => chooseToken(id)}
							>
								{name}
							</Button>
						))}
					</div>
					{mode === "play" &&
						scene.walls.some(({ kind }) => kind === "door") && (
							<div className="flex max-h-40 flex-wrap gap-1 overflow-y-auto">
								{scene.walls
									.filter(({ kind }) => kind === "door")
									.map((door, index) => (
										<Button
											key={door.id}
											type="button"
											size="touch"
											variant="ghost"
											onClick={() => flipDoor(door.id)}
										>
											<DoorOpen /> {door.isOpen ? "Fechar" : "Abrir"} entrada{" "}
											{index + 1}
										</Button>
									))}
							</div>
						)}
				</section>

				<section
					className="space-y-2 border-t border-border/70 pt-4"
					aria-label="Carta da sessão"
				>
					<Button
						type="button"
						size="touch"
						variant={card ? "secondary" : "outline"}
						className="w-full justify-start"
						aria-expanded={card}
						onClick={() => setCard(!card)}
					>
						<ScrollText /> {card ? "Fechar carta" : "Abrir carta da vigia"}
					</Button>
					{card && (
						<article className="rounded-lg border border-amber-400/25 bg-amber-400/8 p-3">
							<p className="text-xs font-medium text-amber-300">
								Carta encontrada
							</p>
							<h3 className="mt-1 font-display text-lg">À próxima vigia</h3>
							<p className="mt-1.5 text-sm leading-relaxed text-foreground/85">
								Se a lanterna da torre apagar antes do amanhecer, procure o
								ferrolho solto na entrada. Passe em silêncio. Alguém ainda
								responde do lado de dentro.
							</p>
						</article>
					)}
				</section>

				<section
					className="space-y-3 border-t border-border/70 pt-4"
					aria-label="Dados e resultados"
				>
					<h3 className="flex items-center gap-2 font-semibold">
						<Dice5 size={16} /> Dados
					</h3>
					<div className="flex flex-wrap gap-1.5">
						{["d4", "d6", "d8", "d10", "d12", "d20", "d100"].map((value) => (
							<Button
								key={value}
								type="button"
								size="touch"
								variant="outline"
								className="tabular-nums"
								onClick={() => roll(value)}
								disabled={Boolean(animation)}
								aria-label={`Rolar ${value}`}
							>
								{value}
							</Button>
						))}
					</div>
					<form className="flex min-w-0 gap-2" onSubmit={submitRoll}>
						<label className="sr-only" htmlFor={formulaId}>
							Fórmula dos dados
						</label>
						<Input
							id={formulaId}
							className="min-h-[44px]"
							type="text"
							value={formula}
							maxLength={DICE_FORMULA_MAX_LENGTH}
							aria-invalid={Boolean(rollError)}
							onChange={(event) => {
								setFormula(event.target.value);
								setRollError("");
							}}
						/>
						<Button type="submit" size="touch" disabled={Boolean(animation)}>
							Rolar
						</Button>
					</form>
					{rollError && (
						<output className="text-sm text-destructive">{rollError}</output>
					)}
					{rolls.length > 0 && (
						<ol
							aria-label="Resultados recentes"
							aria-live="polite"
							className="max-h-52 space-y-1.5 overflow-y-auto"
						>
							{rolls.map(({ id, formula, total, values, modifier }) => (
								<li
									key={id}
									className="flex items-center gap-2 rounded-lg border border-border/70 bg-background/60 p-2.5"
								>
									<div className="min-w-0 flex-1">
										<p className="break-words text-sm font-semibold">
											{formula}
										</p>
										<p className="break-words text-xs tabular-nums text-muted-foreground">
											{values.join(" + ")}
											{modifier !== 0
												? ` ${modifier > 0 ? "+" : "−"} ${Math.abs(modifier)}`
												: ""}
										</p>
									</div>
									<strong className="text-lg tabular-nums text-primary">
										{total}
									</strong>
								</li>
							))}
						</ol>
					)}
				</section>
			</aside>
			{!imported && (
				<p className="text-xs text-muted-foreground lg:col-span-2">
					Aventura de Michael E. Shea (CC BY 4.0). Carta original do Arkhiveon.{" "}
					<a
						className="underline underline-offset-2"
						href="https://slyflourish.com/lazy_gm_resource_document.html#the-night-blade"
						target="_blank"
						rel="noreferrer"
					>
						Fonte e créditos
					</a>
				</p>
			)}
		</div>
	);
}
