import { describe, expect, it } from "vitest";
import {
	addInlineMention,
	editInlineMentions,
	findMentionQuery,
	getInlineMentions,
	plainMentionText,
	searchMentions,
} from "./inline-mentions";

const dandi = {
	kind: "character" as const,
	id: "dandi-1",
	name: "Dandi Diavolo",
	path: "/sheets/dandi-1",
};
const salmoura = {
	kind: "location" as const,
	id: "location-1",
	name: "São Salmoura",
	path: "/locations/location-1",
};
describe("inline mentions", () => {
	it("suggests partial names, handles accents and keeps the typed label", () => {
		const query = findMentionQuery("Um recado para Dandi", 20);
		expect(query?.text).toBe("Dandi");
		expect(searchMentions([salmoura, dandi], "dandi")).toEqual([dandi]);
		expect(searchMentions([salmoura], "sao sal")).toEqual([salmoura]);
		if (!query) throw new Error("A sugestão deveria existir.");
		const saved = addInlineMention("Um recado para Dandi", query, dandi);
		expect(plainMentionText(saved)).toBe("Um recado para Dandi");
		expect(getInlineMentions(saved)).toEqual([
			expect.objectContaining({
				kind: "character",
				id: "dandi-1",
				label: "Dandi",
			}),
		]);
	});
	it("retains references when writing beside them and clears a reference whose text was edited", () => {
		const saved = addInlineMention(
			"Vi @Dandi",
			{ from: 3, to: 9, text: "Dandi", explicit: true },
			dandi,
		);
		const extended = editInlineMentions(saved, "Vi Dandi Diavolo hoje");
		expect(getInlineMentions(extended)).toHaveLength(1);
		expect(plainMentionText(extended)).toBe("Vi Dandi Diavolo hoje");
		expect(
			getInlineMentions(editInlineMentions(extended, "Vi Dani Diavolo hoje")),
		).toHaveLength(0);
	});
	it("preserves existing literal text and ignores unsupported targets", () => {
		const original = "um [[local antigo]] [[script:foo|<img>]]";
		expect(plainMentionText(original)).toBe(original);
		expect(getInlineMentions(original)).toEqual([]);
	});
});
