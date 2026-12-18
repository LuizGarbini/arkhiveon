import { describe, expect, it } from "vitest";
import {
	canControlVTTToken,
	canPlaceTokenAsPlayer,
	tableRole,
	tokenImageForViewer,
} from "./permissions";

const token = { characterId: "hero", controlledBy: [], isLocked: false };

describe("VTT token control", () => {
	it("lets authenticated campaign staff administer locked tokens", () => {
		for (const role of ["owner", "editor"]) {
			expect(
				canControlVTTToken({ ...token, isLocked: true }, role, true, []),
			).toBe(true);
		}
		expect(canControlVTTToken(token, null, true, [])).toBe(false);
	});

	it("allows explicit controllers without requiring a linked character", () => {
		expect(
			canControlVTTToken(
				{ ...token, characterId: null, controlledBy: ["player"] },
				"player",
				false,
				[],
			),
		).toBe(true);
		expect(
			canControlVTTToken(
				{ ...token, controlledBy: ["other"] },
				"player",
				false,
				[],
			),
		).toBe(false);
	});

	it("requires explicit control of a clone even with a stale character reference", () => {
		const clone = { ...token, hasIndependentSheet: true };
		const owners = [{ id: "hero", userId: "player", createdBy: "author" }];
		expect(canControlVTTToken(clone, "player", false, owners)).toBe(false);
		expect(canControlVTTToken(clone, "author", false, owners)).toBe(false);
		expect(
			canControlVTTToken(
				{ ...clone, controlledBy: ["player"] },
				"player",
				false,
				owners,
			),
		).toBe(true);
		expect(canControlVTTToken(clone, "owner", true, owners)).toBe(true);
	});
	it("recognizes the linked character user or creator, not an unrelated character", () => {
		expect(
			canControlVTTToken(token, "player", false, [
				{ id: "hero", userId: "player" },
			]),
		).toBe(true);
		expect(
			canControlVTTToken(token, "player", false, [
				{ id: "hero", createdBy: "player" },
			]),
		).toBe(true);
		expect(
			canControlVTTToken(token, "player", false, [
				{ id: "other", userId: "player" },
			]),
		).toBe(false);
		expect(
			canControlVTTToken(token, "player", false, [
				{ id: "hero", userId: "other" },
			]),
		).toBe(false);
		expect(canControlVTTToken(token, "player", false, [])).toBe(false);
	});

	it("denies locked tokens to players even when they own or control them", () => {
		expect(
			canControlVTTToken(
				{ ...token, isLocked: true, controlledBy: ["player"] },
				"player",
				false,
				[{ id: "hero", userId: "player" }],
			),
		).toBe(false);
	});
});

describe("tokenImageForViewer", () => {
	const visible = {
		avatarUrl: "https://img.test/hero.png",
		layer: "token" as const,
		isHidden: false,
	};

	it("shows any token image to the GM", () => {
		expect(tokenImageForViewer(visible, true)).toBe(visible.avatarUrl);
		expect(tokenImageForViewer({ ...visible, layer: "gm" }, true)).toBe(
			visible.avatarUrl,
		);
		expect(tokenImageForViewer({ ...visible, isHidden: true }, true)).toBe(
			visible.avatarUrl,
		);
	});

	it("shows players only visible tokens with an image", () => {
		expect(tokenImageForViewer(visible, false)).toBe(visible.avatarUrl);
		expect(
			tokenImageForViewer({ ...visible, layer: "gm" }, false),
		).toBeUndefined();
		expect(
			tokenImageForViewer({ ...visible, isHidden: true }, false),
		).toBeUndefined();
		expect(
			tokenImageForViewer({ ...visible, avatarUrl: null }, false),
		).toBeUndefined();
		expect(
			tokenImageForViewer({ ...visible, avatarUrl: null }, true),
		).toBeUndefined();
	});
});

describe("papel na mesa", () => {
	it("dono é mestre; co-mestre (editor) não vê como mestre mas gerencia tokens", () => {
		expect(tableRole({ ownerId: "u1", myRole: "owner" }, "u1")).toEqual({
			isGM: true,
			isCoGM: false,
		});
		expect(tableRole({ ownerId: "dono", myRole: "editor" }, "u2")).toEqual({
			isGM: false,
			isCoGM: true,
		});
		expect(tableRole({ ownerId: "dono", myRole: "viewer" }, "u3")).toEqual({
			isGM: false,
			isCoGM: false,
		});
		expect(tableRole(undefined, "u1")).toEqual({ isGM: false, isCoGM: false });
		expect(tableRole({ ownerId: "u1", myRole: "owner" }, null)).toEqual({
			isGM: false,
			isCoGM: false,
		});
	});

	it("só habilita o editor delegado, preservando o titular e a revogação", () => {
		const campaign = { ownerId: "dono", myRole: "editor" };
		expect(tableRole(campaign, "co", "co")).toEqual({
			isGM: true,
			isCoGM: false,
		});
		expect(tableRole(campaign, "dono", "co").isGM).toBe(true);
		expect(tableRole(campaign, "outro", "co").isGM).toBe(false);
		expect(tableRole(campaign, "co", null)).toEqual({
			isGM: false,
			isCoGM: true,
		});
		expect(tableRole({ ...campaign, myRole: "viewer" }, "co", "co").isGM).toBe(
			false,
		);
		expect(tableRole(undefined, "co", "co").isGM).toBe(false);
	});

	it("co-mestre controla token de monstro e de outro jogador", () => {
		const { isGM, isCoGM } = tableRole(
			{ ownerId: "dono", myRole: "editor" },
			"co",
		);
		const monster = { characterId: null, controlledBy: [], isLocked: false };
		const otherPlayer = {
			characterId: "c-1",
			controlledBy: ["player"],
			isLocked: false,
		};
		expect(canControlVTTToken(monster, "co", isGM || isCoGM, [])).toBe(true);
		expect(
			canControlVTTToken(otherPlayer, "co", isGM || isCoGM, [
				{ id: "c-1", userId: "player" },
			]),
		).toBe(true);
	});
});

describe("jogador coloca token (0081)", () => {
	it("só viewer e só na cena publicada", () => {
		expect(canPlaceTokenAsPlayer({ isActive: true }, "viewer")).toBe(true);
		expect(canPlaceTokenAsPlayer({ isActive: false }, "viewer")).toBe(false);
		expect(canPlaceTokenAsPlayer(null, "viewer")).toBe(false);
		expect(canPlaceTokenAsPlayer({ isActive: true }, undefined)).toBe(false);
		// Mestre e co-mestre seguem pelo INSERT direto, não por este caminho.
		expect(canPlaceTokenAsPlayer({ isActive: true }, "owner")).toBe(false);
		expect(canPlaceTokenAsPlayer({ isActive: true }, "editor")).toBe(false);
	});
});
