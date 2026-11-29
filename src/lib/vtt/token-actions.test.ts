import { describe, expect, it } from "vitest";
import { characterDefaults } from "@/lib/store/character-slice";
import { normalizeTableResources } from "@/lib/table-resources";
import { prepareTokenPaste, shouldConfirmTokenDelete } from "./token-actions";
import type { PastedToken } from "./token-clipboard";

const spawn = {
	name: "Dante 2",
	characterId: "original",
	controlledBy: ["jogador"],
	hpCurrent: null,
	hpMax: null,
	tempHp: null,
} as PastedToken;
const original = {
	...characterDefaults,
	id: "original",
	createdAt: 0,
	characterName: "Dante",
	health: 7,
	healthMax: 17,
	tempHealth: 3,
	tableResources: normalizeTableResources({ inspiration: 2 }),
};

describe("confirmar ações dos tokens", () => {
	it("desvincula o clone e guarda a ficha e o PV atuais", () => {
		const [clone] = prepareTokenPaste(
			[{ ...spawn, sheet: original }],
			"independent",
		);
		expect(clone).toMatchObject({
			characterId: null,
			controlledBy: [],
			hpCurrent: 7,
			hpMax: 17,
			tempHp: 3,
			sheet: { characterName: "Dante 2", tableResources: { inspiration: 2 } },
		});
		expect(clone.sheet).not.toBe(original);
		expect(original.characterName).toBe("Dante");
	});

	it("mantém o vínculo somente na opção oficial e preserva PV avulso", () => {
		const plain = {
			...spawn,
			characterId: null,
			hpCurrent: 4,
			hpMax: 8,
			tempHp: 2,
		};
		expect(
			prepareTokenPaste([{ ...spawn, sheet: original }], "linked")[0],
		).toMatchObject({ characterId: "original", sheet: undefined });
		expect(prepareTokenPaste([plain], "independent")[0]).toMatchObject(plain);
	});

	it("protege Delete quando o foco está em um diálogo ou outra ferramenta", () => {
		const request = { key: "Delete", tool: "select", blocked: false, count: 2 };
		expect(shouldConfirmTokenDelete(request)).toBe(true);
		expect(shouldConfirmTokenDelete({ ...request, blocked: true })).toBe(false);
		expect(shouldConfirmTokenDelete({ ...request, tool: "wall" })).toBe(false);
		expect(shouldConfirmTokenDelete({ ...request, count: 0 })).toBe(false);
	});
});
