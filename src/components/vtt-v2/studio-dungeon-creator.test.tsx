// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { type RefObject, useLayoutEffect } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { LightLevel } from "@/lib/vtt/vision";
import { createDungeonDraft } from "./studio-dungeon";
import { DungeonCreator } from "./studio-dungeon-creator";
import type { StudioMap } from "./studio-model";
import type { StudioCameraControls } from "./studio-table-3d";
import type { StudioTableScene } from "./studio-table-model";

// Cada caso monta a mesa inteira. Sozinhos passam rápido; com a suíte
// completa em paralelo, alguns passam de 5 s.
vi.setConfig({ testTimeout: 15_000 });

const audio = vi.hoisted(() => ({
	play: vi.fn(async () => true),
	dispose: vi.fn(),
	setVolume: vi.fn(),
}));
vi.mock("@/lib/vtt/ambience-audio", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/vtt/ambience-audio")>()),
	createAmbiencePlayer: () => audio,
}));
const focusRegion = vi.hoisted(() => vi.fn());
const prepare = vi.hoisted(() =>
	vi.fn<
		(
			map: StudioMap,
			options?: { includePlan?: boolean; signal?: AbortSignal },
		) => Promise<StudioTableScene>
	>(),
);
vi.mock("./map-canvas", () => ({ MapThumbnail: () => null }));
vi.mock("./studio-map-table", () => ({ prepareStudioMapTable: prepare }));
vi.mock("./studio-table-3d", () => ({
	default: ({
		scene,
		ambientLight,
		cameraRef,
		cameraMode,
	}: {
		cameraRef?: RefObject<StudioCameraControls | null>;
		scene: StudioTableScene;
		ambientLight?: LightLevel;
		cameraMode?: "orbit" | "tactical";
	}) => {
		useLayoutEffect(() => {
			if (!cameraRef) return;
			cameraRef.current = {
				focusRegion,
				focus: vi.fn(),
				focusTokens: vi.fn(),
				reframe: vi.fn(),
				pointOnScreen: vi.fn(),
				zoomBy: vi.fn(),
				center: vi.fn(),
			};
			return () => {
				cameraRef.current = null;
			};
		}, [cameraRef]);
		return (
			<output
				data-light={ambientLight}
				data-camera-mode={cameraMode}
			>{`3D de ${scene.title}`}</output>
		);
	},
}));
afterEach(() => {
	cleanup();
	prepare.mockReset();
	focusRegion.mockClear();
});

it("preserva o circuito escolhido ao abrir a cripta e o ossuário conectados", () => {
	const onOpen = vi.fn();
	render(<DungeonCreator onOpen={onOpen} />);
	fireEvent.click(screen.getByRole("button", { name: "Circuito" }));
	expect(
		screen
			.getByRole("button", { name: "Circuito" })
			.getAttribute("aria-pressed"),
	).toBe("true");
	fireEvent.click(
		screen.getByRole("checkbox", { name: "Gerar ossuário no andar inferior" }),
	);
	fireEvent.click(
		screen.getByRole("checkbox", {
			name: "Preparar pistas nos dois andares e encontro no ossuário",
		}),
	);
	fireEvent.click(screen.getByRole("button", { name: "Ossuário" }));
	expect(screen.getByText(/Ossuário inferior ·/)).toBeTruthy();
	fireEvent.click(
		screen.getByRole("button", { name: "Abrir os dois andares" }),
	);
	const [upper, [lower]] = onOpen.mock.calls[0];
	expect(upper.id).not.toBe(lower.id);
	for (const map of [upper, lower])
		expect(
			Object.values(map.tiles).filter((tile) => tile === "door"),
		).toHaveLength(12);
	expect(upper.doors[0].target).toEqual({ mapId: lower.id });
	expect(lower.doors[0].target).toEqual({ mapId: upper.id });
	expect(upper.entryPoint).toEqual(upper.token);
	expect(lower.entryPoint).toEqual(lower.token);
	expect(upper.generatedEncounter).toBeUndefined();
	expect(upper.generatedClue?.kind).toBe("crypt-descent");
	expect(lower.generatedEncounter?.enemyPoints).toHaveLength(2);
});

it("recria a mesma planta e mobília em outra sessão mantendo a ligação dos novos andares", async () => {
	const onOpen = vi.fn();
	const first = render(<DungeonCreator onOpen={onOpen} />);
	fireEvent.click(screen.getByText("Código da planta"));
	fireEvent.click(screen.getByRole("button", { name: "Circuito" }));
	fireEvent.click(
		screen.getByRole("checkbox", {
			name: "Gerar ossuário no andar inferior",
		}),
	);
	fireEvent.click(screen.getByRole("button", { name: "Variar mobília" }));
	await act(async () =>
		fireEvent.click(screen.getByRole("button", { name: "Copiar código" })),
	);
	const code = (
		screen.getByLabelText(
			"Cole um código para recriar a planta",
		) as HTMLInputElement
	).value;
	fireEvent.click(
		screen.getByRole("button", { name: "Abrir os dois andares" }),
	);
	const [upper, [lower]] = onOpen.mock.calls[0];
	first.unmount();

	render(<DungeonCreator onOpen={onOpen} />);
	fireEvent.click(screen.getByText("Código da planta"));
	const field = screen.getByLabelText("Cole um código para recriar a planta");
	fireEvent.change(field, { target: { value: "Arkhiveon1.inválido" } });
	fireEvent.click(screen.getByRole("button", { name: "Carregar planta" }));
	expect(
		screen.getByText("Código de planta inválido ou de outra versão."),
	).toBeTruthy();
	fireEvent.change(field, { target: { value: code } });
	fireEvent.click(screen.getByRole("button", { name: "Carregar planta" }));
	fireEvent.click(
		screen.getByRole("button", { name: "Abrir os dois andares" }),
	);
	const [restoredUpper, [restoredLower]] = onOpen.mock.calls[1];
	for (const [original, restored] of [
		[upper, restoredUpper],
		[lower, restoredLower],
	]) {
		expect(restored.tiles).toEqual(original.tiles);
		expect(restored.props).toEqual(original.props);
		expect(restored.effects).toEqual(original.effects);
		expect(restored.id).not.toBe(original.id);
	}
	expect(restoredUpper.doors[0].target).toEqual({ mapId: restoredLower.id });
	expect(restoredLower.doors[0].target).toEqual({ mapId: restoredUpper.id });
});

it("volta à planta e à mobília escolhidas antes de abrir os andares no editor", async () => {
	const onOpen = vi.fn<(map: StudioMap, related?: StudioMap[]) => void>();
	vi.spyOn(Math, "random").mockReturnValueOnce(0.25);
	render(<DungeonCreator onOpen={onOpen} />);
	const button = (name: string) => screen.getByRole("button", { name });
	const open = () => {
		fireEvent.click(button("Abrir os dois andares"));
		const [upper, related] = onOpen.mock.lastCall ?? [];
		if (!upper || !related?.[0]) throw Error("Andares ausentes");
		return { upper, lower: related[0] };
	};
	fireEvent.click(
		screen.getByRole("checkbox", { name: "Gerar ossuário no andar inferior" }),
	);
	const original = open();

	fireEvent.click(button("Ossuário"));
	fireEvent.click(button("Variar mobília"));
	const furnished = open();
	expect(furnished.upper.props).toEqual(original.upper.props);
	expect(furnished.lower.tiles).toEqual(original.lower.tiles);
	expect(furnished.lower.props).not.toEqual(original.lower.props);

	fireEvent.click(button("Outra planta"));
	const alternative = open();
	expect(alternative.upper.tiles).not.toEqual(original.upper.tiles);
	expect(button("Próxima variação")).toHaveProperty("disabled", true);

	await act(async () => {
		fireEvent.click(screen.getByRole("combobox", { name: "Luz da cena" }));
	});
	const darkness = await screen.findByRole("option", { name: "Escuridão" });
	await act(async () => fireEvent.mouseMove(darkness));
	await act(async () => fireEvent.click(darkness));
	fireEvent.click(button("Variação anterior"));
	const restored = open();
	expect(restored.lower.ambientLight).toBe("dark");
	expect(restored.lower.props).toEqual(furnished.lower.props);
	expect(restored.upper.tiles).toEqual(original.upper.tiles);
	expect(restored.upper.doors?.[0]?.target).toEqual({
		mapId: restored.lower.id,
	});

	fireEvent.click(button("Variação anterior"));
	expect(button("Variação anterior")).toHaveProperty("disabled", true);
	expect(open().lower.props).toEqual(original.lower.props);
	fireEvent.click(button("Próxima variação"));
	expect(open().lower.props).toEqual(furnished.lower.props);
	fireEvent.click(button("Variar mobília"));
	expect(button("Próxima variação")).toHaveProperty("disabled", true);
	expect(open().upper.tiles).toEqual(original.upper.tiles);
});

it("testa o som sob demanda e salva a ambiência de cada andar, inclusive silêncio", async () => {
	const onOpen = vi.fn();
	vi.stubGlobal("AudioContext", class {});
	try {
		render(<DungeonCreator onOpen={onOpen} />);
		fireEvent.click(
			screen.getByRole("checkbox", {
				name: "Gerar ossuário no andar inferior",
			}),
		);
		const select = () => screen.getByRole("combobox", { name: "Som da cena" });
		const preview = () => screen.getByRole("button", { name: "Ouvir prévia" });
		expect(audio.play).not.toHaveBeenCalled();
		await act(async () => fireEvent.click(select()));
		const hearth = await screen.findByRole("option", { name: "Lareira" });
		await act(async () => fireEvent.mouseMove(hearth));
		await act(async () => fireEvent.click(hearth));
		expect(select().textContent).toContain("Lareira");
		await act(async () => fireEvent.click(preview()));
		expect(audio.play).toHaveBeenCalledExactlyOnceWith("hearth");

		fireEvent.click(screen.getByRole("button", { name: "Ossuário" }));
		expect(audio.dispose).toHaveBeenCalledOnce();
		await act(async () => fireEvent.click(select()));
		const silent = await screen.findByRole("option", { name: "Sem som" });
		await act(async () => fireEvent.mouseMove(silent));
		await act(async () => fireEvent.click(silent));
		expect(preview()).toHaveProperty("disabled", true);
		fireEvent.click(screen.getByRole("button", { name: "Cripta" }));
		expect(select().textContent).toContain("Lareira");
		fireEvent.click(
			screen.getByRole("button", { name: "Abrir os dois andares" }),
		);
		const [upper, [lower]] = onOpen.mock.calls[0];
		expect(upper.ambiencePreset).toBe("hearth");
		expect(lower.ambiencePreset).toBeUndefined();
	} finally {
		vi.unstubAllGlobals();
	}
});

it("carrega a prévia 3D sob demanda e descarta a resposta atrasada do outro andar", async () => {
	const pending: Array<{ map: StudioMap; finish: () => void }> = [];
	prepare.mockImplementation(
		(map) =>
			new Promise((resolve) => {
				pending.push({
					map,
					finish: () =>
						resolve({
							title: map.name,
							image: "mapa.webp",
							width: map.width * 40,
							height: map.height * 40,
							top: 0,
							bottom: map.height * 40,
							cell: 40,
							tokens: [],
							walls: [],
						}),
				});
			}),
	);
	const onOpen = vi.fn();
	render(<DungeonCreator onOpen={onOpen} />);
	fireEvent.click(
		screen.getByRole("checkbox", { name: "Gerar ossuário no andar inferior" }),
	);
	expect(prepare).not.toHaveBeenCalled();

	fireEvent.click(screen.getByRole("button", { name: "Prévia 3D" }));
	await waitFor(() => expect(pending).toHaveLength(1));
	fireEvent.click(screen.getByRole("button", { name: "Ossuário" }));
	await waitFor(() => expect(pending).toHaveLength(2));
	expect(prepare.mock.calls[0][1]?.signal?.aborted).toBe(true);
	expect(prepare.mock.calls[1][1]?.signal?.aborted).toBe(false);
	await act(async () => pending[1].finish());
	expect(screen.getByText("3D de Ossuário inferior")).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Enquadrar local" }));
	fireEvent.click(
		await screen.findByRole("menuitem", { name: "Santuário funerário" }),
	);
	expect(focusRegion).toHaveBeenCalledOnce();
	const [from, to] = focusRegion.mock.calls[0];
	const sanctum = pending[1].map.roomLabels?.find(
		({ purpose }) => purpose === "cryptSanctum",
	);
	if (!sanctum) throw Error("Santuário ausente.");
	expect(from.x).toBeLessThan(sanctum.point.x * pending[1].map.width * 40);
	expect(to.x).toBeGreaterThan(sanctum.point.x * pending[1].map.width * 40);
	await act(async () => {
		fireEvent.click(screen.getByRole("combobox", { name: "Luz da cena" }));
	});
	const darkness = await screen.findByRole("option", { name: "Escuridão" });
	await act(async () => fireEvent.mouseMove(darkness));
	await act(async () => fireEvent.click(darkness));
	expect(
		screen.getByText("3D de Ossuário inferior").getAttribute("data-light"),
	).toBe("dark");
	expect(pending).toHaveLength(2);
	await act(async () => pending[0].finish());
	expect(screen.queryByText("3D de Cripta esquecida")).toBeNull();

	const preview = screen.getByText("3D de Ossuário inferior");
	const angle = screen.getByRole("button", { name: "Vista de cima" });
	expect(preview.getAttribute("data-camera-mode")).toBe("orbit");
	fireEvent.click(angle);
	expect(angle.getAttribute("aria-pressed")).toBe("true");
	expect(preview.getAttribute("data-camera-mode")).toBe("tactical");
	expect(pending).toHaveLength(2);
	fireEvent.click(screen.getByRole("button", { name: "Variar mobília" }));
	await waitFor(() => expect(pending).toHaveLength(3));
	expect(screen.getByText("3D de Ossuário inferior")).toBe(preview);
	expect(screen.getByText("Atualizando a prévia…")).toBeTruthy();
	await act(async () => pending[2].finish());
	expect(screen.getByText("3D de Ossuário inferior")).toBe(preview);
	expect(screen.queryByText("Atualizando a prévia…")).toBeNull();
	expect(preview.getAttribute("data-camera-mode")).toBe("tactical");
	fireEvent.click(angle);
	expect(preview.getAttribute("data-camera-mode")).toBe("orbit");
	expect(pending[2].map.tiles).toEqual(pending[1].map.tiles);
	expect(pending[2].map.props).not.toEqual(pending[1].map.props);

	fireEvent.click(
		screen.getByRole("button", { name: "Abrir os dois andares" }),
	);
	const [upper, [lower]] = onOpen.mock.calls[0];
	expect(upper.ambientLight).toBeUndefined();
	expect(lower.ambientLight).toBe("dark");
	expect(lower.tiles).toEqual(pending[1].map.tiles);
	expect(upper.props).toEqual(pending[0].map.props);
	expect(lower.props).toEqual(pending[2].map.props);
});

it("transforma um rascunho em um mapa jogável e restaura a mesma entrada pelo código", async () => {
	const onOpen = vi.fn<(map: StudioMap, related?: StudioMap[]) => void>();
	const first = render(<DungeonCreator onOpen={onOpen} />);
	const button = (name: string) => screen.getByRole("button", { name });
	fireEvent.click(button("Desenhar planta"));
	expect(button("Abrir no editor").hasAttribute("disabled")).toBe(true);
	fireEvent.click(button("Linha 2, coluna 2"));
	fireEvent.click(button("Linha 1, coluna 1"));
	expect(
		screen.getByText("Marque uma casa ao lado de uma sala existente."),
	).toBeTruthy();
	fireEvent.click(button("Linha 2, coluna 3"));
	fireEvent.click(button("Linha 2, coluna 4"));
	fireEvent.click(button("Linha 2, coluna 3"));
	expect(
		screen.getByText("Essa sala liga outras partes do mapa."),
	).toBeTruthy();
	fireEvent.click(button("Circuito"));
	fireEvent.click(button("Desenhar planta"));
	expect(button("Linha 2, coluna 4").getAttribute("aria-pressed")).toBe("true");
	fireEvent.click(button("Mudar entrada"));
	fireEvent.click(button("Linha 2, coluna 4"));
	expect(
		button("Linha 2, coluna 4, entrada").getAttribute("aria-pressed"),
	).toBe("true");

	fireEvent.click(
		screen.getByRole("checkbox", { name: "Preparar pista e encontro" }),
	);
	fireEvent.click(button("Abrir no editor"));
	const [map] = onOpen.mock.lastCall ?? [];
	if (!map) throw Error("Mapa desenhado ausente");
	expect(map.roomLabels).toHaveLength(3);
	expect(map.entryPoint).toEqual(map.token);
	expect(map.generatedEncounter?.enemyPoints).toHaveLength(2);

	fireEvent.click(screen.getByText("Código da planta"));
	await act(async () => fireEvent.click(button("Copiar código")));
	const code = (
		screen.getByLabelText(
			"Cole um código para recriar a planta",
		) as HTMLInputElement
	).value;
	expect(code).toMatch(/^Arkhiveon2\./);
	first.unmount();

	render(<DungeonCreator onOpen={onOpen} />);
	fireEvent.click(screen.getByText("Código da planta"));
	fireEvent.change(
		screen.getByLabelText("Cole um código para recriar a planta"),
		{
			target: { value: code },
		},
	);
	fireEvent.click(button("Carregar planta"));
	expect(
		button("Linha 2, coluna 4, entrada").getAttribute("aria-pressed"),
	).toBe("true");
	expect(button("Linha 2, coluna 2").getAttribute("aria-pressed")).toBe("true");
	fireEvent.click(button("Abrir no editor"));
	const [restored] = onOpen.mock.lastCall ?? [];
	expect(restored).toEqual({ ...map, id: restored?.id });
	fireEvent.click(button("Limpar rascunho"));
	expect(button("Abrir no editor").hasAttribute("disabled")).toBe(true);
});

it("desenha a cripta e o ossuário separadamente e recria os dois pelo código", async () => {
	const onOpen = vi.fn<(map: StudioMap, related?: StudioMap[]) => void>();
	const first = render(<DungeonCreator onOpen={onOpen} />);
	const button = (name: string) => screen.getByRole("button", { name });
	fireEvent.click(
		screen.getByRole("checkbox", { name: "Gerar ossuário no andar inferior" }),
	);
	fireEvent.click(button("Desenhar planta"));
	fireEvent.click(button("Linha 1, coluna 1"));
	fireEvent.click(button("Linha 1, coluna 2"));

	fireEvent.click(button("Ossuário"));
	fireEvent.click(button("Desenhar planta"));
	fireEvent.click(button("Linha 3, coluna 2"));
	fireEvent.click(button("Cripta"));
	expect(
		button("Linha 1, coluna 1, entrada").getAttribute("aria-pressed"),
	).toBe("true");
	expect(button("Abrir os dois andares").hasAttribute("disabled")).toBe(true);
	expect(screen.getByText(/duas salas no rascunho do ossuário/)).toBeTruthy();

	fireEvent.click(button("Ossuário"));
	fireEvent.click(button("Linha 2, coluna 2"));
	fireEvent.click(button("Linha 2, coluna 1"));
	fireEvent.click(button("Mudar entrada"));
	fireEvent.click(button("Linha 2, coluna 1"));
	expect(
		button("Linha 2, coluna 1, entrada").getAttribute("aria-pressed"),
	).toBe("true");
	fireEvent.click(button("Abrir os dois andares"));
	const [upper, linked] = onOpen.mock.lastCall ?? [];
	const lower = linked?.[0];
	if (!upper || !lower) throw Error("Andares ausentes");
	expect(upper.roomLabels).toHaveLength(2);
	expect(lower.roomLabels).toHaveLength(3);
	expect(lower.token).toEqual(lower.entryPoint);
	expect(lower.entryPoint?.x).toBeLessThan(0.5);
	expect(lower.entryPoint?.y).toBeLessThan(0.5);
	expect(upper.doors?.[0].target).toEqual({ mapId: lower.id });
	expect(lower.doors?.[0].target).toEqual({ mapId: upper.id });

	fireEvent.click(screen.getByText("Código da planta"));
	await act(async () => fireEvent.click(button("Copiar código")));
	const fieldName = "Cole um código para recriar a planta";
	const code = (screen.getByLabelText(fieldName) as HTMLInputElement).value;
	expect(code.startsWith("Arkhiveon3.")).toBe(true);
	first.unmount();

	render(<DungeonCreator onOpen={onOpen} />);
	fireEvent.click(screen.getByText("Código da planta"));
	fireEvent.change(screen.getByLabelText(fieldName), {
		target: { value: code },
	});
	fireEvent.click(button("Carregar planta"));
	fireEvent.click(button("Ossuário"));
	expect(
		button("Linha 2, coluna 1, entrada").getAttribute("aria-pressed"),
	).toBe("true");
	fireEvent.click(button("Abrir os dois andares"));
	const [restoredUpper, restoredLinked] = onOpen.mock.lastCall ?? [];
	expect(restoredUpper?.tiles).toEqual(upper.tiles);
	expect(restoredLinked?.[0].props).toEqual(lower.props);
	expect(restoredLinked?.[0].entryPoint).toEqual(lower.entryPoint);
});

it("muda as passagens do ossuário sem isolar salas e restaura o percurso pelo código", async () => {
	const onOpen = vi.fn<(map: StudioMap, related?: StudioMap[]) => void>();
	const first = render(<DungeonCreator onOpen={onOpen} />);
	const button = (name: string | RegExp) =>
		screen.getByRole("button", { name });
	fireEvent.click(
		screen.getByRole("checkbox", { name: "Gerar ossuário no andar inferior" }),
	);
	fireEvent.click(button("Ossuário"));
	fireEvent.click(button("Desenhar planta"));
	for (const name of [
		"Linha 1, coluna 1",
		"Linha 1, coluna 2",
		"Linha 2, coluna 2",
		"Linha 2, coluna 1",
	]) {
		fireEvent.click(button(name));
	}
	const countDoors = (map: StudioMap | undefined) =>
		Object.values(map?.tiles ?? {}).filter((tile) => tile === "door").length;
	fireEvent.click(button("Abrir os dois andares"));
	const [originalUpper, originalLinked] = onOpen.mock.lastCall ?? [];
	expect(countDoors(originalLinked?.[0])).toBe(8);
	fireEvent.click(screen.getByText("Passagens entre salas"));
	fireEvent.click(button("Manter só as essenciais"));
	expect(button("Manter só as essenciais").hasAttribute("disabled")).toBe(true);
	expect(screen.getAllByText("Fechada")).toHaveLength(1);
	fireEvent.click(button("Entrada · Sala 2"));
	expect(
		screen.getByText("Essa passagem é a única ligação para parte do mapa."),
	).toBeTruthy();
	fireEvent.click(button("Abrir todas"));
	expect(screen.queryByText("Fechada")).toBeNull();
	fireEvent.click(button("Entrada · Sala 2"));
	expect(button("Entrada · Sala 2").getAttribute("aria-pressed")).toBe("false");
	fireEvent.click(button("Abrir os dois andares"));
	const [upper, linked] = onOpen.mock.lastCall ?? [];
	const lower = linked?.[0];
	expect(upper?.tiles).toEqual(originalUpper?.tiles);
	expect(countDoors(lower)).toBe(6);
	expect(lower?.roomLabels).toHaveLength(4);
	fireEvent.click(screen.getByText("Código da planta"));
	await act(async () => fireEvent.click(button("Copiar código")));
	const fieldName = "Cole um código para recriar a planta";
	const code = (screen.getByLabelText(fieldName) as HTMLInputElement).value;
	expect(code).toMatch(/^Arkhiveon4\./);
	first.unmount();

	render(<DungeonCreator onOpen={onOpen} />);
	fireEvent.click(screen.getByText("Código da planta"));
	fireEvent.change(screen.getByLabelText(fieldName), {
		target: { value: code },
	});
	fireEvent.click(button("Carregar planta"));
	fireEvent.click(button("Ossuário"));
	fireEvent.click(screen.getByText("Passagens entre salas"));
	expect(button("Entrada · Sala 2").getAttribute("aria-pressed")).toBe("false");
	fireEvent.click(button("Abrir os dois andares"));
	const [restoredUpper, restoredLinked] = onOpen.mock.lastCall ?? [];
	expect(restoredUpper?.tiles).toEqual(upper?.tiles);
	expect(restoredLinked?.[0].tiles).toEqual(lower?.tiles);
});

it("leva a escada e o encontro para as salas finais marcadas e recupera a planta pelo código", async () => {
	const onOpen = vi.fn<(map: StudioMap, related?: StudioMap[]) => void>();
	const first = render(<DungeonCreator onOpen={onOpen} />);
	const button = (name: string) => screen.getByRole("button", { name });
	fireEvent.click(
		screen.getByRole("checkbox", { name: "Preparar pista e encontro" }),
	);
	fireEvent.click(button("Desenhar planta"));
	for (const col of [1, 2, 3])
		fireEvent.click(button(`Linha 1, coluna ${col}`));
	fireEvent.click(button("Escolher sala final"));
	expect(button("Linha 1, coluna 1, entrada").hasAttribute("disabled")).toBe(
		true,
	);
	fireEvent.click(button("Linha 1, coluna 2"));
	fireEvent.click(button("Abrir no editor"));
	const [singleFloor] = onOpen.mock.lastCall ?? [];
	expect(singleFloor?.generatedEncounter?.roomAnchor).toEqual({
		x: 0.5,
		y: 0.5,
	});

	fireEvent.click(
		screen.getByRole("checkbox", { name: "Gerar ossuário no andar inferior" }),
	);
	fireEvent.click(button("Ossuário"));
	fireEvent.click(button("Desenhar planta"));
	for (const row of [1, 2, 3])
		fireEvent.click(button(`Linha ${row}, coluna 1`));
	fireEvent.click(button("Escolher sala final"));
	fireEvent.click(button("Linha 2, coluna 1"));
	fireEvent.click(button("Abrir os dois andares"));
	const [upper, related] = onOpen.mock.lastCall ?? [];
	const lower = related?.[0];
	expect(upper?.doors?.[0]?.point).toEqual({ x: 0.5, y: 0.5 });
	expect(lower?.generatedEncounter?.roomAnchor).toEqual({ x: 0.5, y: 0.5 });
	expect(lower?.doors?.[0]?.point).toEqual(lower?.entryPoint);

	fireEvent.click(screen.getByText("Código da planta"));
	await act(async () => fireEvent.click(button("Copiar código")));
	const codeLabel = "Cole um código para recriar a planta";
	const code = screen.getByLabelText<HTMLInputElement>(codeLabel).value;
	expect(code).toMatch(/^Arkhiveon5\./);
	first.unmount();

	render(<DungeonCreator onOpen={onOpen} />);
	fireEvent.click(screen.getByText("Código da planta"));
	fireEvent.change(screen.getByLabelText(codeLabel), {
		target: { value: code },
	});
	fireEvent.click(button("Carregar planta"));
	expect(button("Linha 1, coluna 2, sala final")).toBeTruthy();
	fireEvent.click(button("Ossuário"));
	expect(button("Linha 2, coluna 1, sala final")).toBeTruthy();
	fireEvent.click(button("Abrir os dois andares"));
	const [restored, restoredRelated] = onOpen.mock.lastCall ?? [];
	expect(restored?.doors?.[0]?.point).toEqual(upper?.doors?.[0]?.point);
	expect(restoredRelated?.[0].generatedEncounter).toEqual(
		lower?.generatedEncounter,
	);
	fireEvent.click(button("Mudar entrada"));
	fireEvent.click(button("Linha 2, coluna 1, sala final"));
	expect(
		screen.queryByRole("button", { name: "Sala final automática" }),
	).toBeNull();
});

it("decora salas específicas de cada andar sem mover a escada ou o encontro", async () => {
	const onOpen = vi.fn<(map: StudioMap, related?: StudioMap[]) => void>();
	const seed = vi.spyOn(Math, "random").mockReturnValue(0.31);
	const first = render(<DungeonCreator onOpen={onOpen} />);
	seed.mockRestore();
	const button = (name: string) => screen.getByRole("button", { name });
	const decorate = async (purpose: string) => {
		fireEvent.click(screen.getByText("Decoração das salas"));
		const field = screen.getByRole("combobox", { name: "Decoração da sala 2" });
		await act(async () => fireEvent.click(field));
		const option = await screen.findByRole("option", { name: purpose });
		await act(async () => fireEvent.mouseMove(option));
		await act(async () => fireEvent.click(option));
	};
	for (const name of [
		"Preparar pista e encontro",
		"Gerar ossuário no andar inferior",
	])
		fireEvent.click(screen.getByRole("checkbox", { name }));
	fireEvent.click(button("Desenhar planta"));
	for (const col of [1, 2, 3])
		fireEvent.click(button(`Linha 1, coluna ${col}`));
	fireEvent.click(button("Ossuário"));
	fireEvent.click(button("Desenhar planta"));
	for (const row of [1, 2, 3])
		fireEvent.click(button(`Linha ${row}, coluna 1`));
	fireEvent.click(button("Abrir os dois andares"));
	const [automatic, automaticLevels] = onOpen.mock.lastCall ?? [];
	fireEvent.click(button("Cripta"));
	await decorate("Laboratório arcano");
	fireEvent.click(button("Ossuário"));
	const decorationPanel = screen
		.getByText("Decoração das salas")
		.closest("details");
	if (decorationPanel?.open)
		fireEvent.click(screen.getByText("Decoração das salas"));
	await decorate("Ferraria");
	fireEvent.click(button("Abrir os dois andares"));
	const [upper, levels] = onOpen.mock.lastCall ?? [];
	const lower = levels?.[0];
	expect(upper?.roomLabels).toContainEqual({
		purpose: "arcaneLab",
		name: "Laboratório arcano",
		point: { x: 0.5, y: 0.5 },
	});
	expect(lower?.roomLabels).toContainEqual({
		purpose: "smithy",
		name: "Ferraria",
		point: { x: 0.5, y: 0.5 },
	});
	expect(upper?.props.some(({ asset }) => asset === "spell-lectern")).toBe(
		true,
	);
	expect(lower?.props.some(({ asset }) => asset === "anvil")).toBe(true);
	expect(upper?.tiles).toEqual(automatic?.tiles);
	expect(upper?.doors?.[0]?.point).toEqual(automatic?.doors?.[0]?.point);
	expect(lower?.generatedEncounter).toEqual(
		automaticLevels?.[0].generatedEncounter,
	);

	fireEvent.click(screen.getByText("Código da planta"));
	await act(async () => fireEvent.click(button("Copiar código")));
	const codeLabel = "Cole um código para recriar a planta";
	const code = screen.getByLabelText<HTMLInputElement>(codeLabel).value;
	expect(code).toMatch(/^Arkhiveon6\./);
	first.unmount();

	render(<DungeonCreator onOpen={onOpen} />);
	fireEvent.click(screen.getByText("Código da planta"));
	fireEvent.change(screen.getByLabelText(codeLabel), {
		target: { value: code },
	});
	fireEvent.click(button("Carregar planta"));
	fireEvent.click(button("Abrir os dois andares"));
	const [restored, restoredRelated] = onOpen.mock.lastCall ?? [];
	expect(restored?.props).toEqual(upper?.props);
	expect(restoredRelated?.[0].props).toEqual(lower?.props);
});

it("recria o traçado do bairro e suas passagens pelo código da planta", async () => {
	const onOpen = vi.fn<(map: StudioMap, related?: StudioMap[]) => void>();
	const first = render(<DungeonCreator onOpen={onOpen} />);
	const button = (name: string) => screen.getByRole("button", { name });
	const selectOption = async (name: string, value: string) => {
		await act(async () =>
			fireEvent.click(screen.getByRole("combobox", { name })),
		);
		const option = await screen.findByRole("option", { name: value });
		await act(async () => fireEvent.mouseMove(option));
		await act(async () => fireEvent.click(option));
	};
	await selectOption("Tema", "Bairro do canal");
	await selectOption("Traçado do canal", "Em S");
	fireEvent.click(screen.getByText("Código da planta"));
	await act(async () => fireEvent.click(button("Copiar código")));
	const codeLabel = "Cole um código para recriar a planta";
	const code = screen.getByLabelText<HTMLInputElement>(codeLabel).value;
	expect(code).toMatch(/^Arkhiveon8\./);
	fireEvent.click(button("Abrir bairro e interiores"));
	const [original, originalInteriors] = onOpen.mock.lastCall ?? [];
	first.unmount();

	render(<DungeonCreator onOpen={onOpen} />);
	fireEvent.click(screen.getByText("Código da planta"));
	fireEvent.change(screen.getByLabelText(codeLabel), {
		target: { value: code },
	});
	fireEvent.click(button("Carregar planta"));
	expect(
		screen.getByRole("combobox", { name: "Traçado do canal" }).textContent,
	).toContain("Em S");
	fireEvent.click(button("Abrir bairro e interiores"));
	const [restored, restoredInteriors] = onOpen.mock.lastCall ?? [];
	expect(restored?.tiles).toEqual(original?.tiles);
	expect(restored?.bridges).toEqual(original?.bridges);
	expect(
		restored?.doors?.map(({ label, point }) => ({ label, point })),
	).toEqual(original?.doors?.map(({ label, point }) => ({ label, point })));
	expect(restoredInteriors?.map(({ name }) => name)).toEqual(
		originalInteriors?.map(({ name }) => name),
	);
});

it("escolhe mobília e arquitetura, e um código antigo mantém a mobília original", async () => {
	const onOpen = vi.fn<(map: StudioMap, related?: StudioMap[]) => void>();
	render(<DungeonCreator onOpen={onOpen} />);
	const button = (name: string | RegExp) =>
		screen.getByRole("button", { name });
	const open = () => {
		fireEvent.click(button(/Abrir no editor/));
		const [map] = onOpen.mock.lastCall ?? [];
		if (!map) throw Error("Mapa não abriu");
		return map;
	};
	const load = (code: string) => {
		fireEvent.change(
			screen.getByLabelText("Cole um código para recriar a planta"),
			{ target: { value: code } },
		);
		fireEvent.click(button("Carregar planta"));
	};
	const pressed = (name: string) => button(name).getAttribute("aria-pressed");
	fireEvent.click(screen.getByText("Código da planta"));
	load(
		`Arkhiveon1.${btoa(
			JSON.stringify({
				theme: "temple",
				size: 6,
				layout: "exploration",
				weather: "clear",
				seed: 731,
				includeInteriors: false,
				twoLevels: false,
				withEncounter: false,
				groundDecor: 0,
				lowerDecor: 0,
				sceneLights: {},
				sceneAmbiences: {},
			}),
		)}`,
	);
	expect(screen.getByText(/Este código usa a mobília original/)).toBeTruthy();
	expect(pressed("Normal")).toBe("false");
	const original = open();
	expect(original.props).toEqual(createDungeonDraft("temple", 6, 731).props);

	fireEvent.click(button("Pouca"));
	const few = open().props.length;
	fireEvent.click(button("Rica"));
	expect(open().props.length).toBeGreaterThan(few * 1.5);
	const simple = open().tiles;
	fireEvent.click(button("Elaborada"));
	expect(pressed("Elaborada")).toBe("true");
	expect(pressed("Rica")).toBe("true");
	expect(open().tiles).not.toEqual(simple);
});
