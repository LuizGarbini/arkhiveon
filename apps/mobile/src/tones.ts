import type { Character } from "@/lib/store/types";

/** Cor de cada personagem, tirada da classe. */
type Tone = readonly [hue: number, saturation: number, lightness: number];

const tones: [RegExp, Tone][] = [
	[/combatente|b[aá]rbar|vampir/i, [356, 78, 64]],
	[/especialista|palad|cl[eé]rig|sacerdot/i, [41, 88, 62]],
	[/ocultista|bruxo|bruxa|necromant/i, [282, 72, 70]],
	[/bard/i, [326, 78, 70]],
	[/druid|patrulheir|ca[çc]ador/i, [142, 52, 58]],
	[/feiticeir/i, [14, 88, 65]],
	[/guerreir|cavaleir/i, [212, 58, 68]],
	[/ladin|assassin/i, [172, 48, 56]],
	[/mag[oa]|arcanista/i, [222, 88, 72]],
	[/monge/i, [188, 68, 60]],
];

export function toneOf(
	character: Partial<Pick<Character, "class" | "system">>,
): Tone {
	return (
		tones.find(([pattern]) => pattern.test(character.class ?? ""))?.[1] ??
		(character.system === "vampire" ? [356, 78, 64] : [256, 91, 75])
	);
}

export const ink = ([h, s, l]: Tone, alpha = 1) =>
	`hsla(${h}, ${s}%, ${l}%, ${alpha})`;
