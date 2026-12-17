import { afterEach, expect, it, vi } from "vitest";
import { FAROL_ADVENTURE } from "./studio-adventure-farol";
import { FORJA_ADVENTURE } from "./studio-adventure-forja";
import {
	adventureEdition,
	createAdventureSaver,
	loadAdventureProgress,
} from "./studio-adventure-progress";

afterEach(() => vi.useRealTimers());

it("reconhece a mesma aventura em outra abertura e estranha a que mudou", () => {
	for (const pack of [FAROL_ADVENTURE, FORJA_ADVENTURE]) {
		const edition = adventureEdition(pack.maps());
		expect(adventureEdition(pack.maps())).toBe(edition);
		const [first, ...rest] = pack.maps();
		expect(adventureEdition([{ ...first, name: "Outra" }, ...rest])).not.toBe(
			edition,
		);
	}
});

it("sem armazenamento, a partida segue e nada é restaurado", async () => {
	vi.useFakeTimers();
	const saver = createAdventureSaver();
	const snapshot = vi.fn();
	saver.save("farol", "1", snapshot);
	saver.save("farol", "1", snapshot);
	await vi.advanceTimersByTimeAsync(1000);
	// Várias jogadas próximas viram uma só gravação.
	expect(snapshot).toHaveBeenCalledTimes(1);
	await expect(saver.flush()).resolves.toBeUndefined();
	await expect(loadAdventureProgress()).resolves.toEqual([]);
});
