import {
	ArrowLeft,
	Clock3,
	Download,
	FileUp,
	MapPinned,
	Users,
} from "lucide-react";
import { lazy, type Ref, Suspense, use, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { renderStaticMap } from "./map-canvas";
import {
	createStudioAdventure,
	STUDIO_ADVENTURE_GUIDE,
	STUDIO_ADVENTURE_HOOK,
	STUDIO_ADVENTURE_NAME,
} from "./studio-adventure";
import { FAROL_ADVENTURE } from "./studio-adventure-farol";
import { FORJA_ADVENTURE } from "./studio-adventure-forja";
import {
	ADVENTURE_FORMAT,
	adventureContents,
	adventureFileOf,
	copyAdventureMaps,
	readAdventureFile,
	type StudioAdventurePack,
} from "./studio-adventure-pack";
import {
	adventureEdition,
	createAdventureSaver,
	loadAdventureProgress,
} from "./studio-adventure-progress";
import { type AdventureStory, concealDoors } from "./studio-adventure-story";
import { sendStudioAdventure, sendStudioMap } from "./studio-campaign-export";
import type { StudioLessonStep } from "./studio-lesson";
import type { StudioMap } from "./studio-model";
import { resolveStudioPassage } from "./studio-passage-destination";
import type { StudioTableSnapshot } from "./studio-table";
import type { StudioTableScene } from "./studio-table-model";
import {
	crossTablePassage,
	prepareTableSession,
	type StudioTableSession,
} from "./studio-table-session";

const FILE_ID = "arquivo-";
const StudioTable = lazy(() => import("./studio-table"));

/** Uma partida que continua de onde parou ao reabrir a janela. */
export type PausedAdventure = {
	session?: StudioTableSession;
	snapshot: () => StudioTableSnapshot;
};

type Entry = Omit<StudioAdventurePack, "maps"> & {
	imported?: true;
	contents: ReturnType<typeof adventureContents>;
	scenes: { id: string; title: string; image: Promise<string> | string }[];
	/** Ausente na aventura que usa cenários fixos, sem mapa editável. */
	maps?: StudioMap[];
};

async function paint(map: StudioMap) {
	const canvas = await renderStaticMap({ ...map, grid: false });
	return canvas.toDataURL("image/webp", 0.8);
}

function packEntry(pack: StudioAdventurePack, imported?: true): Entry {
	const maps = pack.maps();
	return {
		...pack,
		imported,
		maps,
		contents: adventureContents(maps),
		scenes: maps.map((map) => ({
			id: map.id,
			title: map.name,
			image: paint(map).catch(() => ""),
		})),
	};
}

function bellEntry(): Entry {
	const scenes = createStudioAdventure();
	return {
		format: ADVENTURE_FORMAT,
		version: 1,
		id: "o-sino-sob-a-agua",
		title: STUDIO_ADVENTURE_NAME,
		hook: STUDIO_ADVENTURE_HOOK,
		language: "pt-BR",
		environment: "Estalagem e cripta",
		levels: "1 a 2",
		players: "2 a 4",
		minutes: [15, 25],
		authors: ["Arkhiveon"],
		license: "Conteúdo original do Arkhiveon",
		guide: STUDIO_ADVENTURE_GUIDE,
		contents: { scenes: 2, characters: 0, enemies: 4, discoveries: 2 },
		scenes: scenes.map(({ studioMapId, title, image }) => ({
			id: studioMapId,
			title,
			image,
		})),
	};
}

const count = (value: number, one: string, many: string) =>
	`${value} ${value === 1 ? one : many}`;

function SceneImage({ image }: { image: Entry["scenes"][number]["image"] }) {
	const source = typeof image === "string" ? image : use(image);
	return source ? (
		<img
			src={source}
			alt=""
			className="aspect-video w-full bg-background object-cover"
		/>
	) : (
		<div className="aspect-video w-full bg-background" />
	);
}

function ScenePicture(props: { image: Entry["scenes"][number]["image"] }) {
	return (
		<Suspense
			fallback={
				<div className="aspect-video w-full animate-pulse bg-card-elevated motion-reduce:animate-none" />
			}
		>
			<SceneImage {...props} />
		</Suspense>
	);
}

function AdventureFacts({ entry }: { entry: Entry }) {
	const [from, to] = entry.minutes;
	return (
		<ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
			<li className="flex items-center gap-1.5">
				<MapPinned className="size-4" aria-hidden="true" />
				{entry.environment}
			</li>
			<li className="flex items-center gap-1.5">
				<Users className="size-4" aria-hidden="true" />
				{entry.players === "livre"
					? "Qualquer grupo"
					: `${entry.players} jogadores, nível ${entry.levels}`}
			</li>
			<li className="flex items-center gap-1.5">
				<Clock3 className="size-4" aria-hidden="true" />
				{from === to ? from : `${from} a ${to}`} min
			</li>
		</ul>
	);
}

function saveFile(name: string, contents: string) {
	const url = URL.createObjectURL(
		new Blob([contents], { type: "application/json" }),
	);
	const link = document.createElement("a");
	link.href = url;
	link.download = `${name}.arkhiveon.json`;
	link.click();
	URL.revokeObjectURL(url);
}

/** A cena aberta e todas as que se alcança a partir dela. */
function linkedMaps(root: StudioMap, maps: readonly StudioMap[]) {
	const found = new Map([[root.id, root]]);
	for (const map of found.values())
		for (const door of map.doors ?? []) {
			const next = resolveStudioPassage(map, door, [
				...found.values(),
				...maps.filter(({ id }) => !found.has(id)),
			])?.destination;
			if (next) found.set(next.id, found.get(next.id) ?? next);
		}
	return [...found.values()];
}

/** O arquivo leva a imagem de fundo dentro dele, e nunca um endereço. */
async function embedBackground(map: StudioMap): Promise<StudioMap> {
	if (!map.background || map.background.startsWith("data:")) return map;
	const response = await fetch(map.background);
	if (!response.ok) throw new Error("Imagem de fundo indisponível.");
	const blob = await response.blob();
	const background = await new Promise<string>((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result));
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(blob);
	});
	return { ...map, background };
}

const saver = createAdventureSaver();
const restoring = new WeakMap<Map<string, PausedAdventure>, Promise<void>>();

/** Devolve as partidas deste aparelho, uma vez por abertura da página. */
function restore(paused: Map<string, PausedAdventure>) {
	const known = restoring.get(paused);
	if (known) return known;
	const loading = loadAdventureProgress().then((saved) => {
		const editions = new Map([
			[FAROL_ADVENTURE.id, adventureEdition(FAROL_ADVENTURE.maps())],
			[FORJA_ADVENTURE.id, adventureEdition(FORJA_ADVENTURE.maps())],
			[bellEntry().id, adventureEdition(undefined)],
		]);
		for (const { id, edition, snapshot } of saved)
			if (!paused.has(id) && editions.get(id) === edition)
				paused.set(id, { snapshot: () => snapshot });
	});
	restoring.set(paused, loading);
	return loading;
}

export default function StudioAdventureDialog({
	campaign,
	current,
	maps,
	onOpenMaps,
	paused,
	playNow,
	onPlayingChange,
}: {
	/** Durante a partida, um toque fora não pode fechar a janela. */
	onPlayingChange?: (playing: boolean) => void;
	/** Abre direto na partida, sem passar pela lista. */
	playNow?: string;
	campaign?: string;
	current: StudioMap;
	maps: readonly StudioMap[];
	onOpenMaps: (maps: StudioMap[]) => void;
	/** Partidas em andamento, guardadas por quem abre esta janela. */
	paused: Map<string, PausedAdventure>;
}) {
	if (typeof indexedDB !== "undefined") use(restore(paused));
	const [entries, setEntries] = useState<Entry[]>(() => [
		packEntry(FAROL_ADVENTURE),
		packEntry(FORJA_ADVENTURE),
		bellEntry(),
	]);
	const [openId, setOpenId] = useState<string | null>(playNow ?? null);
	const [testing, setPlaying] = useState(Boolean(playNow));
	function setTesting(playing: boolean) {
		setPlaying(playing);
		onPlayingChange?.(playing);
	}
	const [sending, setSending] = useState(false);
	const [issues, setIssues] = useState<string[]>([]);
	const sendingRef = useRef(false);
	const picker = useRef<HTMLInputElement>(null);
	const entry = entries.find(({ id }) => id === openId);

	function open(id: string | null) {
		setOpenId(id);
		setTesting(false);
		setIssues([]);
	}

	async function send(entry: Entry) {
		if (!campaign || sendingRef.current) return;
		sendingRef.current = true;
		setSending(true);
		setIssues([]);
		try {
			if (entry.maps)
				await sendStudioMap(campaign, entry.maps[0], entry.maps, entry);
			else await sendStudioAdventure(campaign);
		} catch (failure) {
			setIssues([
				failure instanceof Error
					? failure.message
					: "Não foi possível preparar a aventura.",
			]);
			sendingRef.current = false;
			setSending(false);
		}
	}

	async function readFile(file: File | undefined) {
		if (!file) return;
		setIssues([]);
		const reading = readAdventureFile(await file.text().catch(() => ""));
		if (!reading.ok) {
			setIssues(reading.issues);
			return;
		}
		const { maps, ...details } = reading.adventure;
		const id = `${FILE_ID}${crypto.randomUUID()}`;
		setEntries((current) => [
			packEntry({ ...details, id, maps: () => maps }, true),
			...current,
		]);
		open(id);
	}

	async function shareCurrent() {
		setIssues([]);
		const scenes = await Promise.all(
			linkedMaps(current, maps).map(embedBackground),
		).catch(() => null);
		if (!scenes) {
			setIssues([
				"Não foi possível juntar a imagem de fundo ao arquivo. Tente de novo.",
			]);
			return;
		}
		const contents = adventureFileOf({
			format: ADVENTURE_FORMAT,
			version: 1,
			id: current.id,
			title: current.name.trim() || "Minha aventura",
			hook: `Uma aventura que começa em ${current.name.trim() || "um mapa novo"}.`,
			language: "pt-BR",
			environment: current.name.trim() || "Mapa próprio",
			levels: "livre",
			players: "livre",
			minutes: [30, 30],
			authors: ["Autoria da mesa"],
			license: "Uso definido por quem criou",
			guide: [],
			maps: () => scenes,
		});
		// Um arquivo que não volta a abrir não serve de cópia.
		const reading = readAdventureFile(contents);
		if (!reading.ok) {
			setIssues(reading.issues);
			return;
		}
		saveFile(current.name.trim() || "aventura", contents);
	}

	const problems = issues.length > 0 && (
		<div role="alert" className="space-y-1 text-sm text-destructive">
			{issues.slice(0, 6).map((issue) => (
				<p key={issue}>{issue}</p>
			))}
			{issues.length > 6 && <p>E mais {issues.length - 6} problemas.</p>}
		</div>
	);

	if (!entry)
		return (
			<>
				<header className="space-y-1 pr-12">
					<DialogTitle className="font-display text-2xl">Aventuras</DialogTitle>
					<DialogDescription>
						Escolha uma história pronta. Você pode jogar aqui antes de levar
						para a mesa.
					</DialogDescription>
				</header>
				<ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
					{entries.map((item) => (
						<li key={item.id}>
							<button
								type="button"
								onClick={() => open(item.id)}
								className="flex h-full w-full flex-col overflow-hidden rounded-xl border border-border/70 bg-card text-left transition-colors hover:border-primary/60 focus-visible:outline-2 focus-visible:outline-primary"
							>
								<ScenePicture image={item.scenes[0].image} />
								<span className="flex flex-1 flex-col gap-2 p-4">
									<span className="font-display text-lg leading-tight">
										{item.title}
									</span>
									<span className="line-clamp-3 text-sm text-muted-foreground">
										{item.hook}
									</span>
									<span className="mt-auto text-xs text-muted-foreground">
										{count(item.contents.scenes, "cena", "cenas")} ·{" "}
										{item.minutes[0]} a {item.minutes[1]} min
										{item.levels !== "livre" && ` · nível ${item.levels}`}
										{item.imported && " · do seu arquivo"}
									</span>
								</span>
							</button>
						</li>
					))}
				</ul>
				{problems}
				<div className="flex flex-wrap gap-2 border-t border-border/70 pt-4">
					<Button
						type="button"
						size="touch"
						variant="outline"
						onClick={() => picker.current?.click()}
					>
						<FileUp className="size-4" aria-hidden="true" />
						Abrir arquivo de aventura
					</Button>
					<Button
						type="button"
						size="touch"
						variant="ghost"
						onClick={() => void shareCurrent()}
					>
						<Download className="size-4" aria-hidden="true" />
						Baixar o mapa aberto como aventura
					</Button>
					<input
						ref={picker}
						type="file"
						accept=".json,application/json"
						aria-label="Arquivo de aventura"
						className="sr-only"
						tabIndex={-1}
						onChange={(event) => {
							void readFile(event.target.files?.[0]);
							event.target.value = "";
						}}
					/>
				</div>
			</>
		);

	const { contents, maps: scenes } = entry;
	return (
		<>
			<header className="space-y-2 pr-12">
				<Button
					type="button"
					size="touch"
					variant="ghost"
					className="-ml-3 text-muted-foreground"
					disabled={sending}
					onClick={() => (testing ? setTesting(false) : open(null))}
				>
					<ArrowLeft className="size-4" aria-hidden="true" />
					{testing ? "Voltar ao resumo" : "Todas as aventuras"}
				</Button>
				<DialogTitle className="font-display text-2xl">
					{entry.title}
				</DialogTitle>
				{/* Durante a partida, o espaço é da mesa. */}
				<DialogDescription className={testing ? "sr-only" : "max-w-[70ch]"}>
					{entry.hook}
				</DialogDescription>
				{!testing && <AdventureFacts entry={entry} />}
			</header>
			{testing ? (
				<AdventureTable
					key={entry.id}
					id={entry.id}
					maps={scenes}
					lesson={entry.lesson}
					story={entry.story}
					onLeave={() => setTesting(false)}
					paused={paused}
				/>
			) : (
				<>
					<ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
						{entry.scenes.map((scene, index) => (
							<li
								key={scene.id}
								className="overflow-hidden rounded-xl border border-border/70 bg-card"
							>
								<ScenePicture image={scene.image} />
								<h3 className="px-3 py-2.5 text-sm font-medium">
									{index + 1}. {scene.title}
								</h3>
							</li>
						))}
					</ol>
					<section aria-label="O que vem na aventura" className="text-sm">
						<p>
							{[
								count(contents.scenes, "cena ligada", "cenas ligadas"),
								contents.characters &&
									count(contents.characters, "personagem", "personagens"),
								count(contents.enemies, "inimigo", "inimigos"),
								count(
									contents.discoveries,
									"pista ou tesouro",
									"pistas, conversas e tesouros",
								),
							]
								.filter(Boolean)
								.join(", ")}
							.
						</p>
						<p className="mt-1 text-muted-foreground">
							{entry.authors.join(", ")}. {entry.license}.
							{entry.imported &&
								" Veio de um arquivo seu e não foi conferido pelo Arkhiveon."}
						</p>
					</section>
					{entry.guide.length > 0 && (
						<details className="rounded-xl border border-border/70 bg-card px-4">
							<summary className="min-h-[44px] cursor-pointer select-none py-3 text-sm font-medium focus-visible:ring-2 focus-visible:ring-primary">
								Ler roteiro do mestre (revela a história)
							</summary>
							<div className="grid gap-4 pb-4 sm:grid-cols-2">
								{entry.guide.map(({ title, text }) => (
									<section key={title} className="space-y-1">
										<h3 className="text-sm font-medium">{title}</h3>
										<p className="text-sm leading-relaxed text-muted-foreground">
											{text}
										</p>
									</section>
								))}
							</div>
						</details>
					)}
				</>
			)}
			{problems}
			{!testing && (
				<div className="flex flex-wrap justify-end gap-2">
					{paused.has(entry.id) && (
						<Button
							type="button"
							size="touch"
							variant="ghost"
							disabled={sending}
							onClick={() => {
								paused.delete(entry.id);
								void saver.forget(entry.id);
								setTesting(true);
								setIssues([]);
							}}
						>
							Recomeçar
						</Button>
					)}
					{scenes && (
						<>
							<Button
								type="button"
								size="touch"
								variant="ghost"
								disabled={sending}
								onClick={() =>
									saveFile(
										entry.title,
										adventureFileOf({ ...entry, maps: () => scenes }),
									)
								}
							>
								Baixar arquivo
							</Button>
							<Button
								type="button"
								size="touch"
								variant="outline"
								disabled={sending}
								onClick={() => onOpenMaps(copyAdventureMaps(scenes))}
							>
								Editar uma cópia
							</Button>
						</>
					)}
					<Button
						type="button"
						size="touch"
						// Quem veio da campanha veio buscar a aventura, não testá-la.
						variant={campaign ? "outline" : "default"}
						disabled={sending}
						onClick={() => {
							setTesting(true);
							setIssues([]);
						}}
					>
						{paused.has(entry.id) ? "Continuar partida" : "Jogar agora"}
					</Button>
					{campaign && (
						<Button
							type="button"
							size="touch"
							disabled={sending}
							onClick={() => void send(entry)}
						>
							{sending ? "Preparando aventura…" : "Levar para a campanha"}
						</Button>
					)}
				</div>
			)}
		</>
	);
}

function AdventureTable({
	id,
	maps,
	paused,
	lesson,
	story,
	onLeave,
}: {
	id: string;
	story?: AdventureStory;
	onLeave: () => void;
	lesson?: readonly StudioLessonStep[];
	maps?: StudioMap[];
	paused: Map<string, PausedAdventure>;
}) {
	const [resume] = useState(() => paused.get(id)?.snapshot() ?? null);
	const [session] = useState(
		() =>
			paused.get(id)?.session ?? (maps && prepareTableSession(maps[0], maps)),
	);
	const [edition] = useState(() => adventureEdition(maps));
	const keep = (table: Pick<PausedAdventure, "snapshot"> | null) => {
		if (!table) return;
		paused.set(id, { session, snapshot: table.snapshot });
		// Um arquivo aberto ganha outra identidade a cada vez: não há para onde voltar.
		if (!id.startsWith(FILE_ID)) saver.save(id, edition, table.snapshot);
	};
	// O limite fica aqui dentro: acima dele, a espera descartaria a partida.
	return (
		<Suspense
			fallback={
				<output className="p-4 text-muted-foreground">
					Preparando a mesa…
				</output>
			}
		>
			{session ? (
				<PackTable
					session={session}
					resume={resume}
					ref={keep}
					lesson={lesson && { id, steps: lesson }}
					story={story}
					onLeave={onLeave}
				/>
			) : (
				<BellTable resume={resume} ref={keep} />
			)}
		</Suspense>
	);
}

type TableProgress = {
	resume: StudioTableSnapshot | null;
	ref: Ref<Pick<PausedAdventure, "snapshot">>;
};

function PackTable({
	session,
	resume,
	ref,
	lesson,
	story,
	onLeave,
}: TableProgress & {
	session: StudioTableSession;
	story?: AdventureStory;
	onLeave: () => void;
	lesson?: { id: string; steps: readonly StudioLessonStep[] };
}) {
	const scene = use(session.initial);
	return scene ? (
		<StudioTable
			ref={ref}
			resume={resume}
			initialScene={concealDoors(scene, story)}
			lesson={lesson}
			story={story}
			onLeave={onLeave}
			showSamples={false}
			loadPassage={async (from, id) => {
				const next = await crossTablePassage(session, from, id);
				return next && { ...next, scene: concealDoors(next.scene, story) };
			}}
		/>
	) : (
		<p role="alert">Não foi possível preparar a primeira cena.</p>
	);
}

function BellTable({ resume, ref }: TableProgress) {
	const [scenes] = useState(createStudioAdventure);
	const [tavern, crypt] = scenes;
	return (
		<StudioTable
			ref={ref}
			resume={resume}
			initialScene={tavern}
			showSamples={false}
			loadPassage={async (from, id) => {
				const source = scenes.find(({ studioMapId }) => studioMapId === from);
				if (!source?.passages.some((entry) => entry.id === id)) return null;
				const scene: StudioTableScene & typeof tavern =
					source === tavern ? crypt : tavern;
				return { scene, point: scene.passages[0].point };
			}}
		/>
	);
}
