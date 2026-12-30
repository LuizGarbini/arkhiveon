import type { ImageSource } from "expo-image";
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

/** A arte de classe só aparece para quem a escolheu; o resto fica com a inicial, como no site. */
export function chosenArt({ imageUrl }: Pick<Character, "imageUrl">) {
	if (!imageUrl?.startsWith("/presets/")) return undefined;
	return art[imageUrl.replace(/^.*\/|\.\w+$/g, "")];
}

export function CharacterAvatar({
	character,
	size = 48,
}: {
	character: Pick<Character, "characterName" | "imageUrl">;
	size?: number;
}) {
	return (
		<Avatar
			fallback={chosenArt(character)}
			name={character.characterName || "?"}
			round
			size={size}
			uri={character.imageUrl}
		/>
	);
}
