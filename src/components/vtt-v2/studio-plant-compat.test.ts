import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { createCanalDistrict } from "./studio-canal";
import {
	createCryptLevels,
	createDungeonDraft,
	DUNGEON_ROOM_COUNTS,
	DUNGEON_THEMES,
	type DungeonTheme,
} from "./studio-dungeon";

// Um código de planta sem as opções novas recria o mapa de quando foi copiado.
// Estes resumos foram tirados antes da densidade e da arquitetura existirem: se
// um deles mudar, códigos já compartilhados abrem outro mapa.
const digests: Record<DungeonTheme, string> = {
	canal: "2efbd27d5ad98ef3",
	cavern: "c49a421c7e7b1f35",
	crypt: "3371a6adccc91c18",
	fort: "59df27403a3896dd",
	house: "07f157e6962a00de",
	inn: "15379ddeba27f315",
	keep: "33bcf7b82fc41cfd",
	temple: "08ce1efea89a57c6",
	volcano: "12233e77b600387a",
};

const seeds = Array.from({ length: 20 }, (_, index) =>
	Math.imul(index + 1, 0x1f3d5b79),
).map((seed) => seed >>> 0);
const digest = (value: unknown) =>
	createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);

it.each(Object.keys(DUNGEON_THEMES) as DungeonTheme[])(
	"códigos antigos recriam o mesmo mapa: %s",
	(theme) => {
		expect(
			digest(
				DUNGEON_ROOM_COUNTS.map((count) =>
					seeds.map((seed) => createDungeonDraft(theme, count, seed)),
				),
			),
		).toBe(digests[theme]);
	},
);

it("códigos antigos recriam a cripta com ossuário, o posto com encontro e o bairro", () => {
	expect(
		digest(
			seeds.flatMap((seed) => [
				createCryptLevels(6, seed, undefined, "loop", true, [1, 2]),
				createDungeonDraft("keep", 8, seed, "linear", true, 3),
				createCanalDistrict(8, seed, "bairro", "drizzle", "meander"),
			]),
		),
	).toBe("9f93853981cc00ee");
});
