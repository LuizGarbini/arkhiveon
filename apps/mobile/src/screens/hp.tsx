import type { RouteProp } from "@react-navigation/native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { planHpAction } from "@/lib/vtt/hp-quick";
import { healthMax } from "../character";
import { useEntity, useSaveHp } from "../data";
import { type StackParams, useNav } from "../navigation";
import { color, font, gutter, radius, text } from "../theme";
import { Button, HpBar, Touchable, tap, useToast } from "../ui";

const digits = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "⌫"];

/**
 * Ajuste de vida em dois toques: o número e a ação. O teclado é próprio, então
 * nada sobe nem cobre os botões.
 */
export function HpScreen({ route }: { route: RouteProp<StackParams, "Hp"> }) {
	const nav = useNav();
	const toast = useToast();
	const saveHp = useSaveHp();
	const { entity: character } = useEntity("character", route.params.id);
	const [typed, setTyped] = useState("");
	if (!character) return null;

	const max = healthMax(character);
	const temp = character.tempHealth || 0;
	const before = { current: character.health || 0, temp };
	const amount = Number(typed) || 0;
	const state = { ...before, max, canTemp: true };

	function apply(next: { current: number; temp: number }, message: string) {
		if (!character) return;
		nav.goBack();
		if (next.current === before.current && next.temp === before.temp) {
			toast.show("Nada mudou.");
			return;
		}
		void saveHp(character, next).then(
			() =>
				toast.show({
					message,
					tone: "info",
					action: {
						label: "Desfazer",
						onPress: () =>
							void saveHp(
								{ ...character, health: next.current, tempHealth: next.temp },
								before,
							).catch(toast.fail),
					},
				}),
			toast.fail,
		);
	}

	const damage = planHpAction("damage", amount, state).after;
	const heal = planHpAction("heal", amount, state).after;

	return (
		<View style={styles.sheet}>
			<View style={styles.top}>
				<View style={styles.flex}>
					<Text numberOfLines={1} style={text.label}>
						{character.characterName}
					</Text>
					<Text maxFontSizeMultiplier={1.2} style={styles.now}>
						{before.current}
						<Text style={styles.max}>{` / ${max} PV`}</Text>
						{temp > 0 ? (
							<Text style={styles.temp}>{`  +${temp} temp`}</Text>
						) : null}
					</Text>
				</View>
				<Text
					accessibilityLabel={`Valor digitado: ${amount}`}
					maxFontSizeMultiplier={1.1}
					style={[styles.typed, !typed && styles.typedEmpty]}
				>
					{typed || "0"}
				</Text>
			</View>
			<HpBar current={before.current} height={8} max={max} />
			<View style={styles.pad}>
				{digits.map((digit) => (
					<Touchable
						key={digit}
						accessibilityLabel={
							digit === "C" ? "Limpar" : digit === "⌫" ? "Apagar" : digit
						}
						onPress={() => {
							tap();
							setTyped((value) =>
								digit === "C"
									? ""
									: digit === "⌫"
										? value.slice(0, -1)
										: `${value}${digit}`.replace(/^0+/, "").slice(0, 4),
							);
						}}
						style={styles.key}
					>
						<Text allowFontScaling={false} style={styles.keyLabel}>
							{digit}
						</Text>
					</Touchable>
				))}
			</View>
			<View style={styles.actions}>
				<Button
					disabled={amount === 0}
					icon="remove"
					label={amount ? `Dano → ${damage.current}` : "Dano"}
					onPress={() =>
						apply(damage, `${amount} de dano em ${character.characterName}.`)
					}
					style={styles.flex}
					variant="danger"
				/>
				<Button
					disabled={amount === 0}
					icon="add"
					label={amount ? `Cura → ${heal.current}` : "Cura"}
					onPress={() =>
						apply(heal, `${amount} de cura em ${character.characterName}.`)
					}
					style={[styles.flex, styles.heal]}
				/>
			</View>
			<View style={styles.actions}>
				<Button
					disabled={typed === "" && temp === 0}
					label={amount ? `${amount} temporários` : "Zerar temporários"}
					onPress={() =>
						apply({ ...before, temp: amount }, "Vida temporária atualizada.")
					}
					style={styles.flex}
					variant="ghost"
				/>
				<Button
					label="Vida cheia"
					onPress={() => apply({ ...before, current: max }, "Vida cheia.")}
					style={styles.flex}
					variant="ghost"
				/>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	sheet: { gap: 12, padding: gutter, paddingTop: 22, paddingBottom: 28 },
	top: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
	now: { ...text.number, fontSize: 26 },
	max: { color: color.mutedForeground, fontFamily: font.medium, fontSize: 15 },
	temp: { color: color.info, fontFamily: font.semibold, fontSize: 14 },
	typed: {
		...text.number,
		fontSize: 42,
		lineHeight: 48,
		minWidth: 90,
		textAlign: "right",
	},
	typedEmpty: { color: color.muted },
	pad: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	key: {
		flexBasis: "30%",
		flexGrow: 1,
		height: 50,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: radius.md,
		backgroundColor: color.elevated,
	},
	keyLabel: {
		color: color.foreground,
		fontFamily: font.semibold,
		fontSize: 21,
	},
	actions: { flexDirection: "row", gap: 8 },
	heal: { backgroundColor: "hsl(158, 62%, 30%)" },
});
