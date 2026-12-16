import { describe, expect, it } from "vitest";
import { applyDeathRoll, deathState } from "./death-save";

describe("teste contra a morte", () => {
	const none = { successes: 0, failures: 0 };
	it("marca sucesso a partir de 10 e falha abaixo", () => {
		expect(applyDeathRoll(none, 10).saves).toEqual({
			successes: 1,
			failures: 0,
		});
		expect(applyDeathRoll(none, 9).saves).toEqual({
			successes: 0,
			failures: 1,
		});
	});
	it("1 vale duas falhas, sem passar de três", () => {
		expect(applyDeathRoll({ successes: 1, failures: 2 }, 1).saves).toEqual({
			successes: 1,
			failures: 3,
		});
	});
	it("20 levanta e zera as marcas", () => {
		expect(applyDeathRoll({ successes: 1, failures: 2 }, 20)).toMatchObject({
			revived: true,
			saves: none,
		});
	});
	it("três marcas encerram os testes", () => {
		expect(deathState({ successes: 3, failures: 1 })).toBe("stable");
		expect(deathState({ successes: 2, failures: 3 })).toBe("dead");
		expect(deathState(undefined)).toBe("dying");
	});
});
