import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet } from "react-native";
import type { Character } from "@/lib/store/types";
import { classArt } from "../portraits";
import { color } from "../theme";
import { ink, toneOf } from "../tones";

type Portrait = Pick<Character, "class" | "imageUrl" | "system">;

function Picture({ character, style }: { character: Portrait; style: object }) {
	const url = character.imageUrl ?? "";
	const own = /^https?:/.test(url);
	return (
		<Image
			accessible={false}
			contentFit="cover"
			contentPosition={own ? "top" : "center"}
			source={own ? { uri: url } : classArt(character.class ?? "", url)}
			style={style}
			transition={150}
		/>
	);
}

/** Retrato que se desfaz no cartão, tingido pela classe. */
export function CharacterBackdrop({ character }: { character: Portrait }) {
	return (
		<>
			<Picture character={character} style={styles.side} />
			<LinearGradient
				colors={[ink(toneOf(character), 0.12), color.card]}
				end={{ x: 0.35, y: 0 }}
				start={{ x: 0, y: 0 }}
				style={StyleSheet.absoluteFill}
			/>
		</>
	);
}

/** Retrato inteiro, escuro embaixo para o nome. */
export function CharacterPortrait({ character }: { character: Portrait }) {
	const tone = toneOf(character);
	return (
		<>
			<Picture character={character} style={StyleSheet.absoluteFill} />
			<LinearGradient
				colors={[ink(tone, 0.34), ink(tone, 0.1), "hsla(253, 30%, 4%, 0.94)"]}
				locations={[0, 0.4, 0.86]}
				style={StyleSheet.absoluteFill}
			/>
		</>
	);
}

const styles = StyleSheet.create({
	side: { position: "absolute", left: 0, top: 0, bottom: 0, width: 122 },
});
