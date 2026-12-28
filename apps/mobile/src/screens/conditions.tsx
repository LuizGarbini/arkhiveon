import type { RouteProp } from "@react-navigation/native";
import { StyleSheet, Text, View } from "react-native";
import { VTT_CONDITIONS } from "@/lib/vtt/conditions";
import { conditionLook } from "../conditions";
import { Icon } from "../icon";
import { type StackParams, useNav } from "../navigation";
import { useScenes, useTokenActions, useTokens } from "../table";
import { color, radius, text } from "../theme";
import { Button, SheetFrame, Touchable, useToast } from "../ui";

/** O que a peça está sofrendo. Cada toque já vale para a mesa toda. */
export function ConditionsScreen({
	route,
}: {
	route: RouteProp<StackParams, "Conditions">;
}) {
	const nav = useNav();
	const toast = useToast();
	const { sceneId, tokenId } = route.params;
	const scene = useScenes().data?.find((item) => item.id === sceneId);
	const token = useTokens(sceneId).data?.find((item) => item.id === tokenId);
	const { update } = useTokenActions(scene);
	if (!token) return null;
	const { conditions } = token;
	const known = VTT_CONDITIONS.map(({ id }) => id);
	const options = [...known, ...conditions.filter((id) => !known.includes(id))];
	const set = (next: string[]) =>
		void update(token, { conditions: next }).catch(toast.fail);
	return (
		<SheetFrame title={`Condições de ${token.name}`}>
			<View style={styles.grid}>
				{options.map((id) => {
					const { label, icon, tint, soft } = conditionLook(id);
					const on = conditions.includes(id);
					return (
						<Touchable
							key={id}
							accessibilityRole="checkbox"
							accessibilityState={{ checked: on }}
							haptic
							onPress={() =>
								set(
									on
										? conditions.filter((item) => item !== id)
										: [...conditions, id],
								)
							}
							style={[
								styles.option,
								on && { borderColor: tint, backgroundColor: soft },
							]}
						>
							<Icon
								color={on ? tint : color.mutedForeground}
								name={icon}
								size={20}
							/>
							<Text
								adjustsFontSizeToFit
								minimumFontScale={0.8}
								numberOfLines={1}
								style={[text.strong, styles.label, !on && styles.off]}
							>
								{label}
							</Text>
						</Touchable>
					);
				})}
			</View>
			<View style={styles.actions}>
				{conditions.length > 0 ? (
					<Button
						label="Limpar"
						onPress={() => set([])}
						style={styles.flex}
						variant="ghost"
					/>
				) : null}
				<Button
					label="Pronto"
					onPress={() => nav.goBack()}
					style={styles.flex}
				/>
			</View>
		</SheetFrame>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1 },
	grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	option: {
		flexBasis: "46%",
		flexGrow: 1,
		minHeight: 50,
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		paddingHorizontal: 13,
		borderRadius: radius.md,
		borderWidth: 1,
		borderColor: color.border,
		backgroundColor: color.elevated,
	},
	label: { flexShrink: 1 },
	off: { color: color.mutedForeground },
	actions: { flexDirection: "row", gap: 10 },
});
