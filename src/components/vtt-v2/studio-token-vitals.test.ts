import { describe, expect, it } from "vitest";
import { studioVitalImpact } from "./studio-token-vitals";

const full = { current: 20, max: 20, temporary: 4 };

describe("resposta visual dos PV", () => {
	it("distingue dano que consome PV temporários e cura", () => {
		const wounded = { current: 17, max: 20, temporary: 0 };
		expect(studioVitalImpact(full, { ...full, temporary: 1 })).toBe("damage");
		expect(studioVitalImpact(full, wounded)).toBe("damage");
		expect(studioVitalImpact(wounded, { ...wounded, current: 19 })).toBe(
			"heal",
		);
		expect(studioVitalImpact(wounded, { ...wounded, temporary: 4 })).toBe(
			"heal",
		);
	});

	it("não encena impacto ao carregar, remover ou reconfigurar a vida do token", () => {
		expect(studioVitalImpact(undefined, full)).toBeNull();
		expect(studioVitalImpact(full, undefined)).toBeNull();
		expect(studioVitalImpact(full, { ...full })).toBeNull();
		expect(
			studioVitalImpact(full, { current: 10, max: 10, temporary: 4 }),
		).toBeNull();
	});
});
