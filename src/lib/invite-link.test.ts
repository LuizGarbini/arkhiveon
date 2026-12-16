import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	campaignIdFromInvite,
	keepPendingInvite,
	takePendingInvite,
} from "./invite-link";

const ID = "3f2b8a10-1c2d-4e5f-8a9b-0c1d2e3f4a5b";

describe("campaignIdFromInvite", () => {
	it.each([
		`https://arkhiveon.app/join/${ID}`,
		`  https://arkhiveon.app/join/${ID}?origem=chat `,
		`Entra aqui: arkhiveon.app/join/${ID}`,
		ID.toUpperCase(),
	])("aceita %s", (text) => {
		expect(campaignIdFromInvite(text)).toBe(ID);
	});

	it.each([
		"",
		"oi",
		"https://arkhiveon.app/join/",
		`https://arkhiveon.app/campaigns/${ID}`,
		`https://arkhiveon.app/join/${ID}00`,
	])("recusa %s", (text) => {
		expect(campaignIdFromInvite(text)).toBeNull();
	});
});

describe("convite guardado até entrar na conta", () => {
	const id = "22222222-2222-4222-8222-222222222222";
	beforeEach(() => {
		const saved = new Map<string, string>();
		vi.stubGlobal("localStorage", {
			getItem: (key: string) => saved.get(key) ?? null,
			setItem: (key: string, value: string) => saved.set(key, value),
			removeItem: (key: string) => saved.delete(key),
		});
	});
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	it("volta uma única vez", () => {
		keepPendingInvite(id);
		expect(takePendingInvite()).toBe(id);
		expect(takePendingInvite()).toBeNull();
	});

	it("vence em uma hora e recusa o que não é convite", () => {
		vi.useFakeTimers();
		keepPendingInvite(id);
		vi.advanceTimersByTime(61 * 60 * 1000);
		expect(takePendingInvite()).toBeNull();
		keepPendingInvite("../../admin");
		expect(takePendingInvite()).toBeNull();
	});
});
