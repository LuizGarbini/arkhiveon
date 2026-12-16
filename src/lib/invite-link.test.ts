import { describe, expect, it } from "vitest";
import { campaignIdFromInvite } from "./invite-link";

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
