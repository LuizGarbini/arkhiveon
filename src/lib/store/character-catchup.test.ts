import { afterEach, beforeEach, expect, it, vi } from "vitest";

const remote = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("../remote-store", () => ({ loadRemoteCharacters: remote.read }));

import { characterCatchup, mergeReread } from "./character-catchup";
import type { Character, RPGState } from "./types";

const sheet = (id: string, health: number) => ({ id, health }) as Character;
let state: Partial<RPGState>;
const start = () =>
	characterCatchup(
		() => state as RPGState,
		(patch) => {
			state = { ...state, ...patch };
		},
	);

beforeEach(() => {
	vi.useFakeTimers();
	remote.read.mockReset();
	state = { activeCampaignId: "mesa", characters: [sheet("odila", 14)] };
});
afterEach(() => vi.useRealTimers());

it("só relê depois de uma queda", async () => {
	remote.read.mockResolvedValue([sheet("odila", 9)]);
	const catchup = start();
	catchup.status("SUBSCRIBED");
	await vi.advanceTimersByTimeAsync(1000);
	expect(remote.read).not.toHaveBeenCalled();

	catchup.status("CHANNEL_ERROR");
	catchup.status("SUBSCRIBED");
	await vi.advanceTimersByTimeAsync(1000);
	expect(state.characters?.[0].health).toBe(9);
	catchup.stop();
});

it("tenta de novo se a leitura falhar na volta", async () => {
	remote.read
		.mockRejectedValueOnce(new Error("Failed to fetch"))
		.mockResolvedValue([sheet("odila", 9)]);
	const catchup = start();
	catchup.status("CLOSED");
	catchup.status("SUBSCRIBED");
	await vi.advanceTimersByTimeAsync(5000);
	expect(remote.read).toHaveBeenCalledTimes(2);
	expect(state.characters?.[0].health).toBe(9);
	catchup.stop();
});

it("o que mudou na tela durante a leitura vale mais que ela", () => {
	const odila = sheet("odila", 14);
	const bento = sheet("bento", 21);
	const changed = sheet("bento", 20);
	const created = sheet("nova", 8);
	const merged = mergeReread(
		[odila, bento, sheet("apagada", 1)],
		[odila, changed, created],
		[sheet("odila", 9), sheet("bento", 21), sheet("apagada", 1)],
	);
	expect(merged.map(({ id, health }) => [id, health])).toEqual([
		["odila", 9],
		["bento", 20],
		["nova", 8],
	]);
});
