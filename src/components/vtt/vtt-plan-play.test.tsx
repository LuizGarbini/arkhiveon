// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useRPGStore } from "@/lib/store";
import { characterDefaults } from "@/lib/store/character-slice";
import type { Character } from "@/lib/store/types";
import { useCombatStore } from "@/lib/vtt/combat-store";
import { useMoveStore } from "@/lib/vtt/move-store";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { VTTPlanPlay } from "./vtt-plan-play";

vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: { id: "odila" } }) }));
vi.mock("./vtt-board-attacks", () => ({
	VTTBoardAttacks: () => <button type="button">Ataques</button>,
}));

const scene = {
	id: "cais",
	campaignId: "mesa",
	name: "Cais",
	gridType: "square",
	gridSize: 50,
	gridScaleDistance: 1.5,
	gridScaleUnit: "m",
	gridOffsetX: 0,
	gridOffsetY: 0,
	isActive: true,
} as VTTScene;
const hero = {
	id: "peca",
	name: "Odila",
	sceneId: "cais",
	layer: "token",
	characterId: "ficha",
	controlledBy: [],
	conditions: [],
	sizeCells: 1,
	x: 375,
	y: 25,
	isHidden: false,
	isLocked: false,
} as unknown as VTTToken;

const onLocate = vi.fn();
const view = (props: Partial<Parameters<typeof VTTPlanPlay>[0]> = {}) => (
	<VTTPlanPlay
		scene={scene}
		tokens={[hero]}
		canSee={() => true}
		walls={[]}
		boardRef={{ current: null }}
		pickingTargetRef={{ current: false }}
		userId="odila"
		characterOwners={[{ id: "ficha", createdBy: "odila" }]}
		canManage={false}
		linkedSheetHp=""
		tokenAvatars={new Map()}
		onLocate={onLocate}
		{...props}
	/>
);

beforeEach(() => {
	onLocate.mockClear();
	useVTTStore.setState({
		tokens: [hero],
		selectedTokenIds: [],
		viewport: { x: 0, y: 0, scale: 1 },
	});
	useRPGStore.setState({
		activeCampaignId: "mesa",
		characters: [
			{
				...characterDefaults,
				id: "ficha",
				characterName: "Odila",
				createdBy: "odila",
				system: "dnd5e",
				speed: 30,
				speedUnit: "ft",
			} as unknown as Character,
		],
	});
	useMoveStore.setState({ moves: [], status: "ready" });
	useCombatStore.setState({
		sceneId: "cais",
		status: "ready",
		combatId: "luta",
		round: 1,
		turnId: "vez",
		combatants: [{ id: "vez", tokenId: "peca" }] as never,
	});
});
afterEach(cleanup);

test("sem nada escolhido, a faixa do personagem escolhe e localiza a peça", () => {
	render(view());
	fireEvent.click(screen.getByRole("button", { name: "Localizar Odila" }));
	expect(useVTTStore.getState().selectedTokenIds).toEqual(["peca"]);
	expect(onLocate).toHaveBeenCalledWith(hero);
	expect(screen.queryByRole("button", { name: "Ataques" })).toBeNull();
});

test("a peça escolhida mostra ataques, testes e, por último, as outras opções", () => {
	render(view({ attacker: hero }));
	const names = screen
		.getAllByRole("button")
		.map((button) => button.getAttribute("aria-label") ?? button.textContent);
	expect(names.slice(-3)).toEqual([
		"Ataques",
		"Testes de Odila",
		"Mais opções de Odila",
	]);
	fireEvent.click(screen.getByRole("button", { name: "Mais opções de Odila" }));
	expect(useVTTStore.getState().activeTokenIdForMenu).toBe("peca");
});

test("o arrasto avisa quando passa do deslocamento e quando não é a vez", () => {
	const { container, rerender } = render(
		view({ attacker: hero, dragFrom: { id: "peca", x: 175, y: 25 } }),
	);
	const label = () =>
		container
			.querySelector("[data-vtt-drag-distance]")
			?.textContent?.replace(/\s/g, " ");
	expect(label()).toBe("6 m de 9 m");
	rerender(view({ attacker: hero, dragFrom: { id: "peca", x: 775, y: 25 } }));
	expect(label()).toBe("12 m de 9 mAcima do deslocamento");
	useCombatStore.setState({ turnId: "outra", combatants: [] });
	rerender(view({ attacker: hero, dragFrom: { id: "peca", x: 175, y: 25 } }));
	expect(label()).toBe("6 mAinda não é a sua vez");
	// O mestre move qualquer peça sem receber aviso de vez.
	rerender(
		view({
			attacker: hero,
			canManage: true,
			dragFrom: { id: "peca", x: 175, y: 25 },
		}),
	);
	expect(label()).toBe("6 m");
});

test("peça travada pelo mestre continua na faixa e não vira outra cópia", () => {
	render(
		view({ tokens: [{ ...hero, isLocked: true }], onSpawnToken: vi.fn() }),
	);
	expect(screen.getByRole("button", { name: "Localizar Odila" })).toBeTruthy();
	expect(
		screen.queryByRole("button", { name: /Colocar|Escolher personagem/ }),
	).toBeNull();
});

test("o pedido feito na tela escura vale também para a faixa da mesa", () => {
	sessionStorage.clear();
	useRPGStore.setState({ characters: [] });
	const { rerender } = render(view({ tokens: [] }));
	expect(
		screen.getByRole("button", { name: "Pedir personagem ao mestre" }),
	).toBeTruthy();
	sessionStorage.setItem("vtt:pedido-personagem:mesa:odila", "1");
	rerender(view({ tokens: [] }));
	expect(screen.queryByRole("button")).toBeNull();
	expect(screen.getByText(/Pedido enviado ao mestre/)).toBeTruthy();
	sessionStorage.clear();
});

test("com duas peças, a faixa fica com a última usada e troca pelo menu", async () => {
	const wolf = { ...hero, id: "lobo", name: "Lobo", controlledBy: ["odila"] };
	const tokens = [hero, wolf];
	useVTTStore.setState({ tokens });
	const { rerender } = render(view({ tokens }));
	screen.getByRole("button", { name: "Localizar Odila" });
	rerender(view({ tokens, attacker: wolf }));
	screen.getByRole("button", { name: "Trocar personagem" });
	rerender(view({ tokens }));
	screen.getByRole("button", { name: "Localizar Lobo" });
	fireEvent.click(screen.getByRole("button", { name: "Trocar personagem" }));
	fireEvent.click(await screen.findByRole("menuitem", { name: "Odila" }));
	expect(useVTTStore.getState().selectedTokenIds).toEqual(["peca"]);
	expect(onLocate).toHaveBeenCalledWith(hero);
});
