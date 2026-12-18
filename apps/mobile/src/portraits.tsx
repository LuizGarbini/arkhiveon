import type { ImageSource } from "expo-image";
import { getCharacterPresetUrl } from "@/lib/character-presets";
import type { Character } from "@/lib/store/types";
import { Avatar } from "./ui";

const art: Record<string, ImageSource> = {
	warrior: require("../assets/presets/warrior.jpg"),
	mage: require("../assets/presets/mage.jpg"),
	rogue: require("../assets/presets/rogue.jpg"),
	cleric: require("../assets/presets/cleric.jpg"),
	vampire: require("../assets/presets/vampire.jpg"),
	detective: require("../assets/presets/detective.jpg"),
};

/** Classes em português que a regra do site ainda não reconhece. */
const inEnglish: [RegExp, string][] = [
	[/bruxo|feiticeir|arcanista/i, "mage"],
	[/bard|patrulheir|ca[çc]ador/i, "rogue"],
	[/monge|sacerdot/i, "cleric"],
	[/combatente/i, "rogue"],
	[/ocultista|especialista/i, "detective"],
];

/** A mesma arte de classe do site, para quem ainda não escolheu um retrato. */
export function classArt(charClass: string, imageUrl = ""): ImageSource {
	const word = inEnglish.find(([pattern]) => pattern.test(charClass))?.[1];
	const path = imageUrl.startsWith("/presets/")
		? imageUrl
		: getCharacterPresetUrl(word ?? charClass);
	const name = path.replace(/^.*\/|\.\w+$/g, "");
	return (art[name] ?? art.warrior) as ImageSource;
}

export function CharacterAvatar({
	character,
	size,
}: {
	character: Pick<Character, "characterName" | "class" | "imageUrl">;
	size?: number;
}) {
	return (
		<Avatar
			fallback={classArt(character.class ?? "", character.imageUrl)}
			name={character.characterName || "?"}
			size={size}
			uri={character.imageUrl}
		/>
	);
}
