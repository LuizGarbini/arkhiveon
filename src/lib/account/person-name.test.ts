import { describe, expect, it } from "vitest";
import { memberLabel, personName } from "./person-name";

describe("personName", () => {
	it.each([
		[{ full_name: "Ana", name: "outra" }, "Ana"],
		[{ name: " Lia Prado " }, "Lia Prado"],
		[{ full_name: "  ", name: "Lia" }, "Lia"],
		[{ full_name: "lia@exemplo.test", name: "Lia" }, "Lia"],
		[{ name: "lia@exemplo.test" }, null],
		[{ full_name: 7 }, null],
		[null, null],
	])("%j vira %s", (user_metadata, expected) => {
		expect(personName({ user_metadata })).toBe(expected);
	});

	it("sem conta, não há nome", () => expect(personName(null)).toBeNull());
});

it("a equipe aparece pelo nome, e o e-mail só completa quando veio", () => {
	expect(memberLabel({ name: "Lia", email: "lia@exemplo.test" })).toBe("Lia");
	expect(memberLabel({ name: null, email: "lia@exemplo.test" })).toBe(
		"lia@exemplo.test",
	);
	expect(memberLabel({ name: null, email: null })).toBe("Participante");
});
