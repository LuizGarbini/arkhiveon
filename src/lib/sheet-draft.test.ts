// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildCharacterFormDefaults } from "@/components/character-sheet/fields";
import {
	clearSheetDraft,
	dropOtherAccountsSheetDrafts,
	readSheetDraft,
	type SheetDraftContent,
	sheetDraftSignature,
	writeSheetDraft,
} from "./sheet-draft";

const ANA = { userId: "ana", campaignId: "mesa-1" };
const BIA = { userId: "bia", campaignId: "mesa-1" };

function content(name: string, characterId = "ficha-1"): SheetDraftContent {
	return {
		characterId,
		step: "details",
		modules: [],
		values: {
			...buildCharacterFormDefaults(undefined, { forCreation: true }),
			characterName: name,
			dexterity: 16,
		},
	};
}

beforeEach(() => localStorage.clear());

describe("rascunho da ficha", () => {
	it("é separado por conta e por campanha", () => {
		writeSheetDraft(ANA, content("Nilo"));
		expect(readSheetDraft(ANA)?.values.characterName).toBe("Nilo");
		expect(readSheetDraft(BIA)).toBeNull();
		expect(readSheetDraft({ ...ANA, campaignId: "mesa-2" })).toBeNull();
	});

	it("recusa conteúdo de outra conta mesmo sob a chave desta", () => {
		writeSheetDraft(ANA, content("Nilo"));
		const raw = localStorage.getItem("arkhiveon:sheet-draft:ana:mesa-1");
		localStorage.setItem("arkhiveon:sheet-draft:bia:mesa-1", raw ?? "");
		expect(readSheetDraft(BIA)).toBeNull();
	});

	it("outra conta no aparelho apaga os rascunhos alheios e mantém os seus", () => {
		writeSheetDraft(ANA, content("Nilo"));
		writeSheetDraft(BIA, content("Mira"));
		localStorage.setItem("outra-coisa", "fica");
		dropOtherAccountsSheetDrafts("bia");
		expect(readSheetDraft(ANA)).toBeNull();
		expect(readSheetDraft(BIA)?.values.characterName).toBe("Mira");
		expect(localStorage.getItem("outra-coisa")).toBe("fica");
	});

	it("campo numérico vazio volta vazio, não zero", () => {
		writeSheetDraft(ANA, content("Nilo"));
		const values = readSheetDraft(ANA)?.values;
		expect(values?.dexterity).toBe(16);
		expect(values?.healthMax).toBeNaN();
		expect(values?.deathSaves.successes).toBeNaN();
	});

	it("só apaga o rascunho da ficha que foi salva", () => {
		writeSheetDraft(ANA, content("Outra", "ficha-2"));
		clearSheetDraft(ANA, "ficha-1");
		expect(readSheetDraft(ANA)?.characterId).toBe("ficha-2");
		clearSheetDraft(ANA, "ficha-2");
		expect(readSheetDraft(ANA)).toBeNull();
	});

	it("ignora JSON quebrado e avisa quando o aparelho não grava", () => {
		localStorage.setItem("arkhiveon:sheet-draft:ana:mesa-1", "{quebrado");
		expect(readSheetDraft(ANA)).toBeNull();
		const setItem = vi
			.spyOn(Storage.prototype, "setItem")
			.mockImplementation(() => {
				throw new DOMException("cheio", "QuotaExceededError");
			});
		expect(writeSheetDraft(ANA, content("Nilo"))).toBe(false);
		setItem.mockRestore();
	});

	it("campos vazios não contam como preenchimento", () => {
		const base = content("");
		const touched = {
			...base,
			values: { ...base.values, hitDice: "", initiative: Number.NaN },
		};
		expect(sheetDraftSignature(touched)).toBe(sheetDraftSignature(base));
		expect(sheetDraftSignature(content("Nilo"))).not.toBe(
			sheetDraftSignature(base),
		);
	});
});
