import { StyleSheet, Text, View } from "react-native";
import type { Character } from "@/lib/store/types";
import { classLine, healthMax, systemName } from "./character";
import { useNav } from "./navigation";
import { CharacterAvatar } from "./portraits";
import { color, font, radius, text, touch } from "./theme";
import { HpBar, Touchable } from "./ui";

/** Uma pessoa do grupo. Na própria linha, a vida abre o ajuste. */
export function PersonRow({
	character,
	mine = false,
}: {
	character: Character;
	mine?: boolean;
}) {
	const nav = useNav();
	const max = healthMax(character);
	const name = character.characterName || "Sem nome";
	const life = (
		<>
			<Text
				maxFontSizeMultiplier={1.2}
				style={[
					styles.life,
					character.health <= max / 4 && { color: color.destructive },
				]}
			>
				{character.health}
				<Text style={styles.lifeMax}>{` de ${max}`}</Text>
			</Text>
			<View style={styles.lifeBar}>
				<HpBar current={character.health} height={4} max={max} />
			</View>
		</>
	);
	return (
		<View style={styles.person}>
			<Touchable
				accessibilityLabel={`Abrir a ficha de ${name}, ${classLine(character)}`}
				onPress={() => nav.navigate("Sheet", { id: character.id })}
				style={styles.personMain}
			>
				<View style={character.health <= 0 && styles.down}>
					<CharacterAvatar character={character} size={mine ? 52 : 44} />
				</View>
				<View style={styles.flex}>
					<Text numberOfLines={1} style={mine ? text.heading : text.strong}>
						{name}
					</Text>
					<Text numberOfLines={1} style={text.small}>
						{classLine(character) || systemName(character.system)}
					</Text>
				</View>
			</Touchable>
			{mine ? (
				<Touchable
					accessibilityLabel={`Pontos de vida: ${character.health} de ${max}. Ajustar`}
					haptic
					onPress={() => nav.navigate("Hp", { id: character.id })}
					style={[styles.lifeBox, styles.lifeTap]}
				>
					{life}
				</Touchable>
			) : (
				<View
					accessibilityLabel={`${character.health} de ${max} pontos de vida`}
					accessible
					style={styles.lifeBox}
				>
					{life}
				</View>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	person: {
		minHeight: 68,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	personMain: {
		flex: 1,
		minWidth: 0,
		minHeight: 68,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
	},
	down: { opacity: 0.4 },
	lifeBox: { width: 84, minHeight: touch, justifyContent: "center", gap: 6 },
	lifeTap: {
		paddingHorizontal: 10,
		borderRadius: radius.sm,
		backgroundColor: color.elevated,
	},
	life: {
		color: color.foreground,
		fontFamily: font.bold,
		fontSize: 17,
		fontVariant: ["tabular-nums"],
	},
	lifeMax: {
		color: color.mutedForeground,
		fontFamily: font.regular,
		fontSize: 13,
	},
	lifeBar: { height: 4 },
});
