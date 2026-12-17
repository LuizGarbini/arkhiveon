import { expect, it } from "vitest";
import { senderMayDrag } from "./drag-permission";
import type { VTTToken } from "./types";

const piece = (over: Partial<VTTToken>) =>
	({ id: "peca", controlledBy: [], isLocked: false, ...over }) as VTTToken;
const may = (who: string, token: Partial<VTTToken>) =>
	senderMayDrag(who, "peca", {
		tokens: [piece(token)],
		owners: [{ id: "ficha-odila", createdBy: "odila" }],
		roles: {
			campaignOwnerId: "mestra",
			memberships: [
				{ userId: "co", role: "editor" },
				{ userId: "odila", role: "viewer" },
			],
		},
	});

it("mestre e co-mestre movem qualquer peça", () => {
	expect(may("mestra", {})).toBe(true);
	expect(may("co", { isLocked: true })).toBe(true);
});

it("jogador só move a própria peça", () => {
	expect(may("odila", {})).toBe(false);
	expect(may("bento", { characterId: "ficha-odila" })).toBe(false);
	expect(may("odila", { characterId: "ficha-odila" })).toBe(true);
	expect(may("odila", { controlledBy: ["odila"] })).toBe(true);
	expect(may("odila", { characterId: "ficha-odila", isLocked: true })).toBe(
		false,
	);
});

it("ficha que eu não posso ler não congela a peça do colega", () => {
	expect(may("bento", { characterId: "reservada" })).toBe(true);
});
