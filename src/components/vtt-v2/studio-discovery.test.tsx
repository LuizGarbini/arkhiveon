// @vitest-environment jsdom

import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { AREA_EFFECTS } from "@/lib/vtt/area-impact";
import StudioAdventureDialog, {
	type PausedAdventure,
} from "./studio-adventure-dialog";
import { FORJA_ADVENTURE } from "./studio-adventure-forja";
import type {
	StudioAttackAim,
	StudioAttackFeedback,
} from "./studio-attack-aim";
import {
	canInspectDiscovery,
	discoveryPoint,
	readDiscoveryTotal,
	resolveDiscovery,
	STUDIO_DISCOVERIES,
	type StudioDiscoveryMarker,
} from "./studio-discovery";
import { StudioDiscoveryDialog } from "./studio-discovery-dialog";
import StudioTable, { type StudioTableSnapshot } from "./studio-table";
import {
	createTavernTable,
	type StudioTableScene,
	tableWall,
} from "./studio-table-model";

// Cada caso monta a mesa inteira. Sozinhos passam rápido; com a suíte
// completa em paralelo, alguns passam de 5 s.
vi.setConfig({ testTimeout: 15_000 });

const audio = vi.hoisted(() => ({
	unlock: vi.fn(async () => {}),
	play: vi.fn(async (_preset: string) => true),
	stop: vi.fn(),
	setVolume: vi.fn(),
	dispose: vi.fn(),
}));
vi.mock("@/lib/vtt/ambience-audio", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/vtt/ambience-audio")>()),
	createAmbiencePlayer: () => audio,
}));

vi.mock("./studio-table-3d", () => ({
	default: ({
		scene,
		onPoint,
		discoveries,
		discoveryOpen,
		openChests,
		initialFocus,
		aimMarkers,
		attackAim,
		attackFeedback,
		moveRange,
		areaTargetIds,
		areas,
		areaImpact,
	}: {
		scene: StudioTableScene;
		onPoint: (point: { x: number; y: number }) => void;
		discoveries?: readonly StudioDiscoveryMarker[];
		discoveryOpen?: boolean;
		openChests?: readonly { x: number; y: number }[];
		initialFocus?: { x: number; y: number };
		aimMarkers?: ReadonlyMap<string, string>;
		attackAim?: StudioAttackAim;
		attackFeedback?: StudioAttackFeedback;
		moveRange?: { centers: readonly { x: number; y: number }[] } | null;
		areaTargetIds?: ReadonlySet<string>;
		areas?: readonly import("./studio-areas").StudioArea[];
		areaImpact?: import("@/lib/vtt/area-impact").AreaImpact | null;
	}) => (
		<>
			<button
				type="button"
				onClick={() => onPoint({ x: 9.5 * scene.cell, y: 8 * scene.cell })}
			>
				Ir ao corredor
			</button>
			<button
				type="button"
				onClick={() => onPoint({ x: 13.5 * scene.cell, y: 8 * scene.cell })}
			>
				Entrar no salão
			</button>
			<button
				type="button"
				onClick={() => onPoint({ x: 14.5 * scene.cell, y: 5 * scene.cell })}
			>
				Ir ao sarcófago
			</button>
			<button
				type="button"
				onClick={() => onPoint({ x: 12.5 * scene.cell, y: 8 * scene.cell })}
			>
				Avançar pelo portão
			</button>
			{scene.theme === "tavern" && (
				<>
					<button
						type="button"
						onClick={() =>
							onPoint({ x: 15 * scene.cell, y: 4.75 * scene.cell })
						}
					>
						Chegar à porta da despensa
					</button>
					<button
						type="button"
						onClick={() =>
							onPoint({ x: 18.5 * scene.cell, y: 5.7 * scene.cell })
						}
					>
						Entrar na despensa
					</button>
				</>
			)}
			<output aria-label="Alcance">
				{JSON.stringify(moveRange?.centers ?? [])}
			</output>
			<output aria-label="Mira no tabuleiro">
				{JSON.stringify({
					attackAim,
					markers: Object.fromEntries(aimMarkers ?? []),
					affected: [...(areaTargetIds ?? [])],
					areas,
					areaImpact,
				})}
			</output>
			<output aria-label="Ataque resolvido no tabuleiro">
				{attackFeedback && JSON.stringify(attackFeedback)}
			</output>
			{discoveries?.map((discovery) => (
				<button type="button" key={discovery.id} onClick={discovery.onInspect}>
					{discovery.label}
				</button>
			))}
			<output aria-label="Posições na vista 3D">
				{JSON.stringify({ initialFocus, tokens: scene.tokens })}
			</output>
			<output aria-label="Baús abertos">{openChests?.length ?? 0}</output>
			<output aria-label="Tampa do cenário">
				{discoveryOpen ? "Aberta" : "Fechada"}
			</output>
		</>
	),
}));

vi.mock("./studio-dice-tray", () => ({
	default: ({ onSettle }: { onSettle: () => void }) => (
		<button type="button" onClick={onSettle}>
			Assentar o dado
		</button>
	),
}));

vi.mock("./studio-table-model", async (importOriginal) => {
	const actual = await importOriginal<typeof import("./studio-table-model")>();
	return {
		...actual,
		rollStudioDice: (formula: string) =>
			actual.rollStudioDice(formula, (faces) => Math.min(faces, 20)),
	};
});

beforeEach(() => {
	vi.stubGlobal("matchMedia", () => ({
		matches: false,
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
	}));
});
afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

async function reachTomb() {
	render(<StudioTable />);
	const corridor = await screen.findByRole("button", {
		name: "Ir ao corredor",
	});
	expect(screen.queryByRole("button", { name: "Inspecionar" })).toBeNull();
	fireEvent.click(corridor);
	fireEvent.click(screen.getByRole("button", { name: "Entrar no salão" }));
	expect(screen.getByText(/Não há caminho livre até lá/)).toBeTruthy();
	expect(screen.queryByRole("button", { name: "Inspecionar" })).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: "Abrir entrada 2" }));
	fireEvent.click(screen.getByRole("button", { name: "Entrar no salão" }));
	fireEvent.click(screen.getByRole("button", { name: "Ir ao sarcófago" }));
	fireEvent.click(screen.getByRole("button", { name: "Inspecionar" }));
	return await screen.findByRole("dialog", { name: "Sarcófago da vigia" });
}

it("abre a mesa no mapa em edição e permite voltar após testar uma demonstração", () => {
	const scene = {
		...createTavernTable(),
		theme: undefined,
		title: "Ossuário inferior",
		studioMapId: "ossuary",
		planImage: "data:image/webp;base64,",
	};
	render(<StudioTable initialScene={scene} />);
	const currentMap = screen.getByRole("button", { name: scene.title });
	expect(currentMap.getAttribute("aria-pressed")).toBe("true");
	expect(screen.getByRole("heading", { name: scene.title })).toBeTruthy();

	fireEvent.click(screen.getByRole("button", { name: "Cripta de Salmoura" }));
	expect(currentMap.getAttribute("aria-pressed")).toBe("false");
	expect(
		screen.getByRole("heading", { name: "Cripta de Salmoura" }),
	).toBeTruthy();

	fireEvent.click(currentMap);
	expect(currentMap.getAttribute("aria-pressed")).toBe("true");
	expect(screen.getByRole("heading", { name: scene.title })).toBeTruthy();
});

it("abre passagem para a luz da tocha na planta sem escurecer os controles", () => {
	const scene: StudioTableScene = {
		...createTavernTable(),
		title: "Corredor escuro",
		studioMapId: "dark-corridor",
		theme: undefined,
		width: 240,
		height: 260,
		top: 40,
		bottom: 240,
		ambientLight: "dark",
		lights: [
			{
				id: "torch",
				sceneId: "dark-corridor",
				shape: "circle",
				source: "torch",
				level: "bright",
				x: 40,
				y: 140,
				radius: 110,
			},
			{
				id: "off",
				sceneId: "dark-corridor",
				shape: "circle",
				source: "torch",
				level: "dark",
				x: 155,
				y: 140,
				radius: 110,
			},
		],
		walls: [tableWall("door", "door", { x: 100, y: 40 }, { x: 100, y: 240 })],
		tokens: [{ id: "scout", name: "Batedora", point: { x: 60, y: 130 } }],
	};
	render(<StudioTable initialScene={scene} />);
	fireEvent.click(screen.getByRole("button", { name: "Planta" }));

	const map = screen.getByRole("img", { name: "Planta de Corredor escuro" });
	const litXs = () =>
		(map.querySelector("mask polygon")?.getAttribute("points") ?? "")
			.split(" ")
			.map((point) => Number(point.split(",")[0]));
	expect(
		map
			.querySelector("rect[mask]")
			?.closest("g")
			?.getAttribute("pointer-events"),
	).toBe("none");
	expect(map.querySelectorAll("mask polygon")).toHaveLength(1);
	expect(Math.max(...litXs())).toBeLessThanOrEqual(100.001);
	const scoutToken = screen.getByRole("button", { name: "Token de Batedora" });
	expect(scoutToken.closest("svg")).toBeNull();
	// Na planta, a inicial distingue a Batedora das demais peças.
	expect(scoutToken.textContent).toBe("B");

	fireEvent.click(screen.getByRole("button", { name: "Abrir porta 1" }));

	expect(Math.max(...litXs())).toBeGreaterThan(125);
});

it("atravessa com o token selecionado, enquadra a chegada e preserva os tokens de cada andar", async () => {
	vi.stubGlobal("AudioContext", class {});
	audio.play.mockClear();
	const departure = { x: 120, y: 120 };
	const landing = { x: 190, y: 110 };
	const scout = { id: "scout", name: "Batedora", point: { x: 80, y: 120 } };
	const companion = { id: "ally", name: "Aprendiz", point: { x: 80, y: 160 } };
	const base = {
		...createTavernTable(),
		theme: undefined,
		planImage: "data:image/webp;base64,",
	};
	const upper = {
		...base,
		title: "Cripta esquecida",
		studioMapId: "upper",
		ambiencePreset: "hearth" as const,
		passages: [{ id: "down", label: "Descer", point: departure }],
		tokens: [scout, companion],
		walls: [tableWall("gate", "door", { x: 100, y: 70 }, { x: 100, y: 170 })],
	};
	const lower = {
		...base,
		title: "Ossuário inferior",
		studioMapId: "lower",
		ambiencePreset: "cave" as const,
		passages: [{ id: "up", label: "Subir", point: landing }],
		tokens: [scout],
		walls: [],
	};
	const loadPassage = vi.fn(async (from: string) =>
		from === "upper"
			? { scene: lower, point: landing }
			: { scene: upper, point: departure },
	);
	render(<StudioTable initialScene={upper} loadPassage={loadPassage} />);
	expect(audio.play).not.toHaveBeenCalled();
	const openAudio = screen.getByRole("button", { name: "Som ambiente" });
	fireEvent.click(openAudio);
	const follow = await screen.findByRole("button", {
		name: /Acompanhar som da mesa/,
	});
	await act(async () => fireEvent.click(follow));
	expect(audio.play).toHaveBeenCalledExactlyOnceWith("hearth");
	fireEvent.click(openAudio);
	const pass = (name: string) =>
		within(screen.getByRole("region", { name: "Passagens" })).getByRole(
			"button",
			{ name },
		);
	// O botão avisa antes do toque se a passagem está bloqueada.
	expect(pass("Descer").getAttribute("aria-description")).toBe("Bloqueada");
	fireEvent.click(pass("Descer"));
	expect(loadPassage).not.toHaveBeenCalled();
	expect(screen.getByText(/parede ou porta fechada entre/)).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Abrir entrada 1" }));
	expect(pass("Descer").getAttribute("aria-description")).toBe("Ao alcance");
	fireEvent.click(pass("Descer"));
	await screen.findByRole("heading", { name: lower.title });
	expect(loadPassage).toHaveBeenCalledWith("upper", "down");
	await waitFor(() => expect(audio.play).toHaveBeenLastCalledWith("cave"));
	expect(
		JSON.parse(
			(await screen.findByLabelText("Posições na vista 3D")).textContent ?? "",
		),
	).toEqual({
		initialFocus: landing,
		tokens: [{ ...scout, point: landing }],
	});

	fireEvent.click(pass("Subir"));
	await screen.findByRole("heading", { name: upper.title });
	expect(loadPassage).toHaveBeenCalledWith("lower", "up");
	await waitFor(() =>
		expect(audio.play.mock.calls).toEqual([["hearth"], ["cave"], ["hearth"]]),
	);
	expect(
		JSON.parse(
			(await screen.findByLabelText("Posições na vista 3D")).textContent ?? "",
		),
	).toEqual({
		initialFocus: departure,
		tokens: [companion, { ...scout, point: departure }],
	});
	expect(screen.getByRole("button", { name: "Fechar entrada 1" })).toBeTruthy();
});

it("encontra a carta ao chegar ao objeto e confirmar o dado físico", async () => {
	const dialog = await reachTomb();
	expect(screen.queryByText(STUDIO_DISCOVERIES.crypt.body)).toBeNull();
	fireEvent.change(within(dialog).getByLabelText("Total com dado físico"), {
		target: { value: "12.5" },
	});
	fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar" }));
	expect(within(dialog).getByText(/Digite o total inteiro/)).toBeTruthy();
	fireEvent.change(within(dialog).getByLabelText("Total com dado físico"), {
		target: { value: "12" },
	});
	fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar" }));
	expect(await screen.findByText(STUDIO_DISCOVERIES.crypt.body)).toBeTruthy();
	expect(screen.getByLabelText("Tampa do cenário").textContent).toBe("Aberta");
});

it("depois de uma falha, deixa achar a pista gastando tempo", async () => {
	const dialog = await reachTomb();
	fireEvent.change(within(dialog).getByLabelText("Total com dado físico"), {
		target: { value: "7" },
	});
	fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar" }));
	const failed = within(
		await screen.findByRole("dialog", { name: STUDIO_DISCOVERIES.crypt.label }),
	);
	expect(failed.getByText("Teste falhou · Investigação 7")).toBeTruthy();
	expect(failed.queryByRole("button", { name: /Rolar/ })).toBeNull();
	expect(screen.getByLabelText("Tampa do cenário").textContent).toBe("Fechada");
	// Dá para deixar para depois e voltar ao mesmo lugar.
	fireEvent.click(failed.getByRole("button", { name: "Fechar" }));
	fireEvent.click(await screen.findByRole("button", { name: "Inspecionar" }));
	fireEvent.click(
		await screen.findByRole("button", { name: "Procurar por dez minutos" }),
	);
	expect(await screen.findByText(STUDIO_DISCOVERIES.crypt.body)).toBeTruthy();
	expect(screen.getByLabelText("Tampa do cenário").textContent).toBe("Aberta");
});

it("registra a rolagem e só abre a carta quando o dado assenta", async () => {
	const dialog = await reachTomb();
	fireEvent.click(
		within(dialog).getByRole("button", { name: /Rolar Investigação/ }),
	);
	expect(screen.queryByText(STUDIO_DISCOVERIES.crypt.body)).toBeNull();
	fireEvent.click(
		await screen.findByRole("button", { name: "Assentar o dado" }),
	);
	expect(await screen.findByText(STUDIO_DISCOVERIES.crypt.body)).toBeTruthy();
	expect(screen.getByText("Pista encontrada · Investigação 23")).toBeTruthy();
});

it("usa distância e portas como limites da inspeção e aceita uma tentativa por cena", () => {
	const discovery = STUDIO_DISCOVERIES.tavern;
	const scene = createTavernTable();
	const point = discoveryPoint(discovery, scene.cell);
	const door = scene.walls.find(({ id }) => id === "tavern-pantry");
	expect(door).toBeTruthy();
	const besideDoor = { x: 15.75 * scene.cell, y: 4.75 * scene.cell };
	const pointPastDoor = { x: 16.65 * scene.cell, y: 4.75 * scene.cell };
	expect(
		canInspectDiscovery(besideDoor, pointPastDoor, scene.cell, scene.walls),
	).toBe(false);
	expect(
		canInspectDiscovery(
			besideDoor,
			pointPastDoor,
			scene.cell,
			scene.walls.map((wall) =>
				wall.id === door?.id ? { ...wall, isOpen: true } : wall,
			),
		),
	).toBe(true);
	expect(
		canInspectDiscovery(scene.tokens[0].point, point, scene.cell, scene.walls),
	).toBe(false);
	expect(readDiscoveryTotal("")).toBeNull();
	const failed = resolveDiscovery(discovery, null, 10);
	expect(failed?.outcome).toBe("missed");
	expect(resolveDiscovery(discovery, failed, 20)).toBe(failed);
});

it.each([40, 1])(
	"revela o ataque quando o dado assenta, inclusive contra um alvo com %d PV",
	async (hp) => {
		const scout = { id: "scout", name: "Batedora", point: { x: 80, y: 120 } };
		const guard = {
			id: "warden",
			name: "Sentinela",
			point: { x: 110, y: 120 },
			hp,
			armorClass: 12,
		};
		const scene: StudioTableScene = {
			...createTavernTable(),
			theme: undefined,
			studioMapId: "training",
			planImage: "data:image/webp;base64,",
			tokens: [scout],
			preparedEnemies: [guard],
			walls: [],
		};
		render(<StudioTable initialScene={scene} />);
		fireEvent.click(
			await screen.findByRole("button", { name: "Testar encontro gerado" }),
		);
		fireEvent.click(screen.getByRole("button", { name: "Atacar" }));
		const targets = screen.getByRole("group", { name: "Alvos do ataque" });
		fireEvent.click(within(targets).getByRole("button", { name: "Sentinela" }));
		fireEvent.click(screen.getByRole("button", { name: "Confirmar ação" }));
		const feedback = await screen.findByLabelText(
			"Ataque resolvido no tabuleiro",
		);
		expect(feedback.textContent).toBe("");

		fireEvent.click(
			await screen.findByRole("button", { name: "Assentar o dado" }),
		);

		expect(JSON.parse(feedback.textContent ?? "")).toMatchObject({
			attackerId: scout.id,
			targetId: guard.id,
			outcome: "critical",
		});
		if (hp === 1) expect(screen.getByText("Vitória")).toBeTruthy();
	},
);

it("mira pelo painel e deixa explícito quando a explosão atinge a própria Batedora", async () => {
	render(<StudioTable />);
	await screen.findByRole("button", { name: "Avançar pelo portão" });
	fireEvent.click(screen.getByRole("button", { name: "Iniciar encontro" }));
	fireEvent.click(screen.getByRole("button", { name: "Atacar" }));
	const enemies = screen.getByRole("group", { name: "Alvos do ataque" });
	expect(
		within(enemies).queryByRole("button", { name: "Batedora" }),
	).toBeNull();
	fireEvent.click(
		within(enemies).getByRole("button", { name: "Guardião da cripta" }),
	);
	expect(
		screen.getByText("Uma passagem fechada separa você do alvo."),
	).toBeTruthy();
	expect(screen.getByRole("button", { name: /Abrir portão/ })).toBeTruthy();
	expect(
		(
			screen.getByRole("button", {
				name: "Confirmar ação",
			}) as HTMLButtonElement
		).disabled,
	).toBe(true);
	const aim = () =>
		JSON.parse(screen.getByLabelText("Mira no tabuleiro").textContent ?? "{}");
	expect(aim().markers).toEqual({ warden: "outside", acolyte: "outside" });
	expect(aim().attackAim).toEqual({
		attackerId: "scout",
		targetId: "warden",
		obstructed: true,
	});

	fireEvent.click(screen.getByRole("button", { name: "Atacar" }));
	fireEvent.click(screen.getByRole("button", { name: "Abrir entrada 2" }));
	fireEvent.click(screen.getByRole("button", { name: "Avançar pelo portão" }));
	fireEvent.click(screen.getByRole("button", { name: "Explosão arcana" }));
	expect(aim().markers).toEqual({ warden: "normal", acolyte: "normal" });
	fireEvent.click(screen.getByRole("button", { name: "Raio" }));
	const centers = screen.getByRole("group", { name: "Centro da explosão" });
	fireEvent.click(within(centers).getByRole("button", { name: "Batedora" }));
	expect(
		screen.getByText("A explosão também atinge o seu grupo."),
	).toBeTruthy();
	expect(aim().attackAim).toBeUndefined();
	expect(aim().affected).toEqual(["scout", "warden"]);

	fireEvent.click(
		within(centers).getByRole("button", { name: "Acólita das marés" }),
	);
	expect(
		screen.queryByText("A explosão também atinge o seu grupo."),
	).toBeNull();
	expect(aim().affected).toEqual(["warden", "acolyte"]);
	expect(aim().areas[0].color).toBe(AREA_EFFECTS.lightning.color);
	const points = aim().areas[0].points;
	expect(points.length).toBeGreaterThan(16);
	fireEvent.click(screen.getByRole("button", { name: "Confirmar ação" }));
	const settle = await screen.findByRole("button", { name: "Assentar o dado" });
	expect(aim().areaImpact).toBeNull();
	expect(screen.queryByLabelText("Resultados recentes")).toBeNull();
	expect(screen.queryByText(/Resistiu/)).toBeNull();
	expect(
		(
			screen.getByRole("button", {
				name: "Fechar entrada 2",
			}) as HTMLButtonElement
		).disabled,
	).toBe(true);
	fireEvent.click(settle);
	const impact = aim().areaImpact;
	expect(impact.effect).toBe("lightning");
	expect(impact.tokenIds).toEqual(["warden", "acolyte"]);
	expect(impact.footprint.points).toEqual(points);
	expect(aim().areas).toBeUndefined();
	expect(screen.getByText(/Guardião da cripta · 20 · Resistiu/)).toBeTruthy();
	expect(screen.getAllByText("6 de dano")).toHaveLength(2);
	const history = screen.getByLabelText("Resultados recentes");
	expect(
		within(history).getByText("Acólita das marés · Resistência CD 12"),
	).toBeTruthy();
	expect(
		within(history).getByText("Guardião da cripta · Resistência CD 12"),
	).toBeTruthy();
	expect(within(history).getByText("Batedora · Explosão arcana")).toBeTruthy();
	fireEvent.click(settle);
	expect(aim().areaImpact.id).toEqual(impact.id);
	expect(within(history).getAllByRole("listitem")).toHaveLength(3);
});

it("joga a aventura, leva a Batedora pelo alçapão e volta à carta encontrada", async () => {
	const paused = new Map<string, PausedAdventure>();
	const dialog = (
		<Dialog open>
			<DialogContent>
				<StudioAdventureDialog
					current={FORJA_ADVENTURE.maps()[0]}
					maps={[]}
					onOpenMaps={vi.fn()}
					paused={paused}
				/>
			</DialogContent>
		</Dialog>
	);
	const { unmount } = render(dialog);
	fireEvent.click(
		await screen.findByRole("button", { name: /O Sino sob a Água/ }),
	);
	fireEvent.click(await screen.findByRole("button", { name: "Jogar agora" }));
	fireEvent.click(
		await screen.findByRole("button", { name: "Chegar à porta da despensa" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Abrir despensa" }));
	fireEvent.click(screen.getByRole("button", { name: "Entrar na despensa" }));
	fireEvent.click(screen.getByRole("button", { name: "Inspecionar" }));
	const clue = within(
		await screen.findByRole("dialog", { name: "Baú da despensa" }),
	);
	fireEvent.change(clue.getByLabelText("Total com dado físico"), {
		target: { value: "12" },
	});
	fireEvent.click(clue.getByRole("button", { name: "Confirmar" }));
	const revealed = within(
		await screen.findByRole("dialog", { name: "A última entrega" }),
	);
	fireEvent.click(revealed.getByRole("button", { name: "Fechar" }));

	fireEvent.click(
		within(screen.getByRole("region", { name: "Passagens" })).getByRole(
			"button",
			{ name: "Descer pelo alçapão" },
		),
	);
	await screen.findByRole("heading", { name: "Cripta de Salmoura" });
	expect(
		screen.getByRole("button", { name: "Guardião da cripta" }),
	).toBeTruthy();
	expect(screen.queryByRole("button", { name: "A última entrega" })).toBeNull();

	fireEvent.click(
		within(screen.getByRole("region", { name: "Passagens" })).getByRole(
			"button",
			{ name: "Subir para a despensa" },
		),
	);
	await screen.findByRole("heading", { name: "Estalagem da Lanterna Baixa" });
	expect(screen.getByRole("button", { name: "A última entrega" })).toBeTruthy();
	expect(screen.getByRole("button", { name: "Capanga do Cais" })).toBeTruthy();

	// Fechar a janela não perde a partida.
	unmount();
	render(dialog);
	fireEvent.click(
		await screen.findByRole("button", { name: /O Sino sob a Água/ }),
	);
	fireEvent.click(
		await screen.findByRole("button", { name: "Continuar partida" }),
	);
	expect(
		await screen.findByRole("button", { name: "A última entrega" }),
	).toBeTruthy();
});

it("mostra a consequência de uma armadilha no ensaio sem oferecer outra tentativa", () => {
	render(
		<StudioDiscoveryDialog
			discovery={{
				...STUDIO_DISCOVERIES.crypt,
				trapConsequence: "O sino da guarda toca.",
			}}
			result={{ outcome: "missed", total: 9 }}
			open
			onOpenChange={vi.fn()}
			onRoll={vi.fn()}
			onSubmitTotal={vi.fn()}
			onSearchSlowly={vi.fn()}
		/>,
	);
	expect(
		screen.getByRole("heading", { name: "Armadilha acionada" }),
	).toBeTruthy();
	expect(screen.getByText("O sino da guarda toca.")).toBeTruthy();
	expect(
		screen.queryByRole("button", { name: /Rolar Investigação/ }),
	).toBeNull();
});

it("ensaia um baú e uma armadilha independentes e conserva o resultado ao mudar de andar", async () => {
	const base = createTavernTable();
	const point = { x: 6 * base.cell, y: 6 * base.cell };
	const scout = { ...base.tokens[0], point };
	const entry = { ...STUDIO_DISCOVERIES.tavern, at: [6, 6] as const };
	const upper: StudioTableScene = {
		...base,
		title: "Arquivo de teste",
		theme: undefined,
		studioMapId: "upper-test",
		planImage: base.image,
		walls: [],
		tokens: [scout],
		passages: [{ id: "down", point, label: "Descer" }],
		discoveries: [
			{
				...entry,
				at: [5.3, 6],
				id: "treasure",
				label: "Baú da intendência",
				title: "Pérolas da intendência",
				body: "Duas pérolas dentro de um estojo.",
				difficulty: 0,
				reward: { name: "Pérola", quantity: 2 },
			},
			{
				...entry,
				at: [6.8, 6],
				id: "trap",
				label: "Ladrilho solto",
				trapConsequence: "O alarme dispara.",
				trapDamage: 4,
			},
			{ ...entry, at: [16, 9], id: "far", label: "Pista distante" },
		],
	};
	const lower: StudioTableScene = {
		...upper,
		studioMapId: "lower-test",
		title: "Porão de teste",
		passages: [{ id: "up", point, label: "Subir" }],
		discoveries: [],
	};
	render(
		<StudioTable
			initialScene={upper}
			loadPassage={async (_from, id) => ({
				scene: id === "down" ? lower : upper,
				point,
			})}
		/>,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: "Abrir Baú da intendência" }),
	);
	const treasure = within(
		screen.getByRole("dialog", { name: "Pérolas da intendência" }),
	);
	expect(treasure.getByText("Tesouro encontrado")).toBeTruthy();
	expect(treasure.queryByLabelText("Total com dado físico")).toBeNull();
	fireEvent.click(treasure.getByRole("button", { name: "Fechar" }));
	expect(screen.getByLabelText("Baús abertos").textContent).toBe("1");
	expect(screen.queryByRole("button", { name: /Pista distante/ })).toBeNull();

	const results = within(
		screen.getByRole("region", { name: "Descobertas da cena" }),
	);
	fireEvent.click(results.getByRole("button", { name: "Ladrilho solto" }));
	const check = within(screen.getByRole("dialog", { name: "Ladrilho solto" }));
	fireEvent.change(check.getByLabelText("Total com dado físico"), {
		target: { value: "6" },
	});
	fireEvent.click(check.getByRole("button", { name: "Confirmar" }));
	const trap = within(
		screen.getByRole("dialog", { name: "Armadilha acionada" }),
	);
	expect(trap.getByText("O alarme dispara.")).toBeTruthy();
	expect(trap.getByText("Dano da armadilha · 4 PV")).toBeTruthy();
	fireEvent.click(trap.getByRole("button", { name: "Fechar" }));
	// O dano vale na exploração, aparece na miniatura e some com o descanso.
	const hurt = JSON.parse(
		screen.getByLabelText("Posições na vista 3D").textContent ?? "",
	).tokens[0].vitals;
	expect(hurt).toMatchObject({ current: 26, max: 30 });
	expect(screen.getByText("Batedora · 26/30 PV")).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Descansar" }));
	expect(screen.queryByText(/26\/30 PV/)).toBeNull();
	expect(
		screen.queryByRole("button", { name: "Inspecionar Ladrilho solto" }),
	).toBeNull();

	const travel = (name: string) =>
		fireEvent.click(
			within(screen.getByRole("region", { name: "Passagens" })).getByRole(
				"button",
				{ name },
			),
		);
	travel("Descer");
	await screen.findByRole("heading", { name: "Porão de teste" });
	expect((await screen.findByLabelText("Baús abertos")).textContent).toBe("0");
	travel("Subir");
	await screen.findByRole("heading", { name: "Arquivo de teste" });
	expect((await screen.findByLabelText("Baús abertos")).textContent).toBe("1");
	expect(
		screen.getByRole("button", { name: "Pérolas da intendência" }),
	).toBeTruthy();
	expect(
		screen.getByRole("button", { name: "Armadilha · Ladrilho solto" }),
	).toBeTruthy();
});

it("o contorno da cripta segue o portão e o saldo da Batedora e dá lugar à mira", async () => {
	render(<StudioTable />);
	await screen.findByRole("button", { name: "Avançar pelo portão" });
	const centers = () =>
		JSON.parse(screen.getByLabelText("Alcance").textContent ?? "[]");
	expect(centers()).toEqual([]);
	fireEvent.click(screen.getByRole("button", { name: "Iniciar encontro" }));
	const destination = { x: 500, y: 320 };
	expect(centers()).toContainEqual({ x: 380, y: 320 });
	expect(centers()).not.toContainEqual(destination);
	fireEvent.click(screen.getByRole("button", { name: "Abrir entrada 2" }));
	expect(centers()).toContainEqual(destination);
	fireEvent.click(screen.getByRole("button", { name: "Atacar" }));
	expect(centers()).toEqual([]);
	fireEvent.click(screen.getByRole("button", { name: "Atacar" }));
	fireEvent.click(screen.getByRole("button", { name: "Avançar pelo portão" }));
	expect(centers()).toEqual([]);
	expect(
		JSON.parse(screen.getByLabelText("Posições na vista 3D").textContent ?? "")
			.tokens[0].point,
	).toEqual(destination);
});

it("mantém o alvo ao avançar e só lança o Raio arcano depois da confirmação e do dado", async () => {
	render(<StudioTable />);
	await screen.findByRole("button", { name: "Avançar pelo portão" });
	const click = (name: string) =>
		fireEvent.click(screen.getByRole("button", { name }));
	// A porta aberta na exploração continua aberta quando o combate começa.
	click("Abrir entrada 2");
	click("Iniciar encontro");
	click("Raio arcano");
	const targets = screen.getByRole("group", { name: "Alvos do ataque" });
	expect(
		within(targets).queryByRole("button", { name: "Batedora" }),
	).toBeNull();
	fireEvent.click(
		within(targets).getByRole("button", { name: "Guardião da cripta" }),
	);
	const reach = () =>
		within(targets)
			.getAllByRole("button")
			.map((button) => button.getAttribute("aria-description"));
	expect(screen.getByText("Alvo fora do alcance.")).toBeTruthy();
	// Com o portão aberto, os dois ficam a uma caminhada da Batedora neste turno.
	expect(reach()).toEqual(["Avançar 1 casa", "Avançar 3 casas"]);
	const aim = () =>
		JSON.parse(screen.getByLabelText("Mira no tabuleiro").textContent ?? "{}");
	expect(aim().attackAim.previewFrom).toEqual({ x: 300, y: 320 });
	click("Avançar 1 casa");
	expect(
		screen.getByText(/5 casas disponíveis · 1 ação disponível/),
	).toBeTruthy();
	expect(screen.getByText("Alvo em alcance.")).toBeTruthy();
	expect(aim().attackAim).toEqual({
		attackerId: "scout",
		targetId: "warden",
		obstructed: false,
	});
	expect(aim().areas).toBeUndefined();
	const feedback = screen.getByLabelText("Ataque resolvido no tabuleiro");
	expect(feedback.textContent).toBe("");
	click("Confirmar ação");
	const settle = await screen.findByRole("button", { name: "Assentar o dado" });
	expect(feedback.textContent).toBe("");
	fireEvent.click(settle);
	expect(JSON.parse(feedback.textContent ?? "")).toMatchObject({
		attackerId: "scout",
		targetId: "warden",
		outcome: "critical",
		projectile: "spell",
	});
	expect(
		screen.getByText(/Raio arcano · 25 contra CA 13 · Crítico/),
	).toBeTruthy();
	const history = within(screen.getByLabelText("Resultados recentes"));
	expect(history.getByText("Batedora · Raio arcano")).toBeTruthy();
	expect(history.getByText("Batedora · Dano")).toBeTruthy();
	expect(history.getByText("2d10")).toBeTruthy();
	expect(screen.getByText("9/9 PV")).toBeTruthy();
});

it("marca na planta apenas os adversários do encontro", async () => {
	render(<StudioTable />);
	await screen.findByRole("button", { name: "Avançar pelo portão" });
	fireEvent.click(screen.getByRole("button", { name: "Planta" }));
	const token = (name: string) =>
		screen.getByRole("button", { name: `Token de ${name}` });
	expect(token("Guardião da cripta").getAttribute("aria-description")).toBe(
		null,
	);

	fireEvent.click(screen.getByRole("button", { name: "Iniciar encontro" }));
	// A planta continua escolhida depois de iniciar o encontro.
	expect(
		screen.getByRole("button", { name: "Planta" }).getAttribute("aria-pressed"),
	).toBe("true");
	expect(token("Guardião da cripta").getAttribute("aria-description")).toBe(
		"Inimigo",
	);
	expect(token("Acólita das marés").getAttribute("aria-description")).toBe(
		"Inimigo",
	);
	expect(token("Batedora").getAttribute("aria-description")).toBe(null);
	expect(token("Guardião da cripta").textContent).toBe("G");
});

it("começa o combate onde a exploração parou e reinicia do mesmo ponto", async () => {
	render(<StudioTable />);
	const click = (name: string) =>
		fireEvent.click(screen.getByRole("button", { name }));
	await screen.findByRole("button", { name: "Ir ao corredor" });
	const scout = () =>
		JSON.parse(screen.getByLabelText("Posições na vista 3D").textContent ?? "")
			.tokens[0].point;
	click("Ir ao corredor");
	const explored = scout();
	click("Iniciar encontro");
	expect(scout()).toEqual(explored);

	// Tocar na porta leva a personagem até ela e gasta o deslocamento.
	click("Abrir entrada 2");
	expect(scout()).not.toEqual(explored);
	expect(screen.getByRole("button", { name: "Fechar entrada 2" })).toBeTruthy();

	click("Opções do encontro");
	fireEvent.click(
		await screen.findByRole("menuitem", { name: "Reiniciar encontro" }),
	);
	expect(scout()).toEqual(explored);
	// O menu esconde o resto da página até terminar de fechar.
	expect(
		await screen.findByRole("button", { name: "Abrir entrada 2" }),
	).toBeTruthy();
});

it("guarda o combate ao preparar o mapa, trocar de cena e fechar a mesa", async () => {
	const table = createRef<{ snapshot: () => StudioTableSnapshot }>();
	const first = render(<StudioTable ref={table} />);
	const click = (name: string) =>
		fireEvent.click(screen.getByRole("button", { name }));
	await screen.findByRole("button", { name: "Ir ao corredor" });
	click("Iniciar encontro");
	click("Encerrar turno");
	const turn = () => screen.getByRole("heading", { name: /^Turno de/ });
	expect(turn().textContent).toBe("Turno de Guardião da cripta");

	click("Preparar");
	click("Jogar");
	expect(turn().textContent).toBe("Turno de Guardião da cripta");

	// Com o portão fechado, o inimigo avisa por que não agiu.
	click("Resolver turno inimigo");
	expect(
		screen.getByText(/Guardião da cripta não encontrou caminho/),
	).toBeTruthy();
	// Só o grupo mexe nas portas, e na própria vez.
	click("Abrir entrada 2");
	expect(screen.getByText(/Espere a vez do grupo/)).toBeTruthy();

	const snapshot = table.current?.snapshot();
	first.unmount();
	render(<StudioTable resume={snapshot} />);
	expect(turn().textContent).toBe("Turno de Acólita das marés");
});

it("a visão do grupo esconde os inimigos até o portão abrir", async () => {
	render(<StudioTable />);
	const click = (name: string) =>
		fireEvent.click(screen.getByRole("button", { name }));
	await screen.findByRole("button", { name: "Ir ao corredor" });
	const onBoard = () =>
		JSON.parse(
			screen.getByLabelText("Posições na vista 3D").textContent ?? "",
		).tokens.map(({ id }: { id: string }) => id);
	click("Visão do grupo");
	expect(onBoard()).toEqual(["scout"]);
	expect(screen.queryByText("Guardião da cripta")).toBeNull();

	click("Iniciar encontro");
	expect(screen.getAllByText("Inimigo oculto")).toHaveLength(2);
	expect(screen.queryByText(/14\/14 PV/)).toBeNull();
	click("Raio arcano");
	expect(screen.getByText(/Nenhum inimigo à vista/)).toBeTruthy();
	click("Raio arcano");

	click("Abrir entrada 2");
	expect(onBoard()).toContain("warden");
	expect(screen.getByText(/14\/14 PV/)).toBeTruthy();
	click("Visão do grupo");
	expect(onBoard()).toHaveLength(3);
});
