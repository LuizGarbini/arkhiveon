import type { ImageSource } from "expo-image";
import { StyleSheet, View } from "react-native";
import { getCharacterPresetUrl } from "@/lib/character-presets";
import type { Character } from "@/lib/store/types";
import { ink, toneOf } from "./tones";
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
	[/bard|patrulheir|ca[çc]ador|\bladin/i, "rogue"],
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
	size = 48,
}: {
	character: Pick<Character, "characterName" | "class" | "imageUrl"> &
		Partial<Pick<Character, "system">>;
	size?: number;
}) {
	const tone = toneOf(character);
	return (
		<View>
			<Avatar
				fallback={classArt(character.class ?? "", character.imageUrl)}
				name={character.characterName || "?"}
				size={size}
				uri={character.imageUrl}
			/>
			{/^https?:/.test(character.imageUrl ?? "") ? null : (
				// Várias classes dividem a mesma arte: a cor diz quem é quem.
				<View
					pointerEvents="none"
					style={[
						StyleSheet.absoluteFill,
						{
							borderRadius: size * 0.28,
							borderWidth: 1.5,
							borderColor: ink(tone, 0.7),
							backgroundColor: ink(tone, 0.2),
						},
					]}
				/>
			)}
		</View>
	);
}
