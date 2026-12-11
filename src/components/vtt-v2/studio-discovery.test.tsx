// @vitest-environment jsdom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
	canInspectDiscovery,
	discoveryPoint,
	readDiscoveryTotal,
	resolveDiscovery,
	STUDIO_DISCOVERIES,
	type StudioDiscoveryMarker,
} from "./studio-discovery";
import StudioTable from "./studio-table";
import { createTavernTable, type StudioTableScene } from "./studio-table-model";

vi.mock("./studio-table-3d", () => ({
	default: ({
		scene,
		onPoint,
		discoveries,
		discoveryOpen,
	}: {
		scene: StudioTableScene;
		onPoint: (point: { x: number; y: number }) => void;
		discoveries?: readonly StudioDiscoveryMarker[];
		discoveryOpen?: boolean;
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
			{discoveries?.map((discovery) => (
				<button type="button" key={discovery.id} onClick={discovery.onInspect}>
					{discovery.label}
				</button>
			))}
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
			actual.rollStudioDice(formula, () => 20),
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
	render(<StudioTable loadStudioMap={vi.fn()} />);
	const corridor = await screen.findByRole("button", {
		name: "Ir ao corredor",
	});
	expect(screen.queryByRole("button", { name: "Inspecionar" })).toBeNull();
	fireEvent.click(corridor);
	fireEvent.click(screen.getByRole("button", { name: "Entrar no salão" }));
	expect(screen.getByText("Parede ou porta fechada.")).toBeTruthy();
	expect(screen.queryByRole("button", { name: "Inspecionar" })).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: "Abrir entrada 2" }));
	fireEvent.click(screen.getByRole("button", { name: "Entrar no salão" }));
	fireEvent.click(screen.getByRole("button", { name: "Ir ao sarcófago" }));
	fireEvent.click(screen.getByRole("button", { name: "Inspecionar" }));
	return await screen.findByRole("dialog", { name: "Sarcófago da vigia" });
}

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

it("retira a interação depois de uma falha e reinicia ao abrir uma nova cena", async () => {
	const dialog = await reachTomb();
	fireEvent.change(within(dialog).getByLabelText("Total com dado físico"), {
		target: { value: "7" },
	});
	fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar" }));
	expect(screen.getByText("A busca não revelou a carta.")).toBeTruthy();
	expect(screen.queryByRole("button", { name: "Inspecionar" })).toBeNull();
	expect(screen.getByLabelText("Tampa do cenário").textContent).toBe("Fechada");
	fireEvent.click(
		screen.getByRole("button", { name: "Estalagem da Lanterna Baixa" }),
	);
	expect(
		screen.queryByText("Busca concluída sem encontrar a carta."),
	).toBeNull();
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
	expect(screen.getByText("Carta encontrada · Investigação 23")).toBeTruthy();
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
