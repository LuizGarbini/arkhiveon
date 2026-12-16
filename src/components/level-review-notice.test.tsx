// @vitest-environment jsdom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Character } from "@/lib/store/types";
import { LevelReviewNotice } from "./level-review-notice";

vi.mock("@/components/character-sheet/use-can-edit-sheet", () => ({
	useCanEditSheet: () => true,
}));
afterEach(cleanup);

it("'Editar o nível' abre a ficha já no campo do nível", async () => {
	render(
		<LevelReviewNotice
			character={
				{
					id: "lia",
					campaignId: "mesa",
					characterName: "Lia",
					system: "dnd5e",
					level: 1,
					xp: 300,
				} as Partial<Character> as Character
			}
		/>,
	);
	fireEvent.click(screen.getByRole("button", { name: "Editar o nível" }));
	await waitFor(() =>
		expect(document.activeElement?.getAttribute("name")).toBe("level"),
	);
});
