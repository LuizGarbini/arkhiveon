import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { color } from "./theme";
import {
	type MapTool,
	mapTools,
	type VttToolsSnapshot,
} from "./vtt-tools-bridge";

const buttons = {
	select: {
		icon: "locate-outline",
		label: "Selecionar",
		hint: "Selecionar e mover tokens",
	},
	pan: { icon: "hand-left-outline", label: "Mover", hint: "Mover a câmera" },
	ruler: { icon: "resize-outline", label: "Régua", hint: "Medir distância" },
	template: {
		icon: "shapes-outline",
		label: "Molde",
		hint: "Usar um molde de magia",
	},
	ping: {
		icon: "radio-outline",
		label: "Ping",
		hint: "Marcar um ponto no mapa",
	},
	fog: {
		icon: "eye-outline",
		label: "Névoa",
		hint: "Editar a névoa de guerra",
	},
} as const;

export function VttToolBar({
	snapshot,
	onReady,
	onSelect,
}: {
	snapshot: VttToolsSnapshot;
	onReady: () => void;
	onSelect: (tool: MapTool) => void;
}) {
	useEffect(() => {
		onReady();
	}, [onReady]);
	return (
		<View style={styles.bar}>
			{mapTools
				.filter((tool) => tool !== "fog" || snapshot.isGM)
				.map((tool) => {
					const { icon, label, hint } = buttons[tool];
					const selected = tool === snapshot.active;
					const ink = selected ? color.primary : color.mutedForeground;
					return (
						<Pressable
							key={tool}
							accessibilityLabel={label}
							accessibilityHint={hint}
							accessibilityRole="button"
							accessibilityState={selected ? { selected: true } : undefined}
							onPress={() => onSelect(tool)}
							style={({ pressed }) => [
								styles.button,
								selected && styles.selected,
								pressed && styles.pressed,
							]}
						>
							<Ionicons accessible={false} name={icon} size={21} color={ink} />
							<Text
								numberOfLines={1}
								maxFontSizeMultiplier={1.4}
								style={[styles.label, { color: ink }]}
							>
								{label}
							</Text>
						</Pressable>
					);
				})}
		</View>
	);
}

const styles = StyleSheet.create({
	bar: {
		flexDirection: "row",
		justifyContent: "center",
		paddingHorizontal: 4,
		paddingVertical: 4,
		gap: 2,
		backgroundColor: color.card,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: color.border,
	},
	button: {
		flex: 1,
		minWidth: 44,
		maxWidth: 104,
		minHeight: 48,
		alignItems: "center",
		justifyContent: "center",
		gap: 3,
		borderRadius: 10,
	},
	label: { fontSize: 11, fontWeight: "600" },
	selected: { backgroundColor: color.primaryMuted },
	pressed: { transform: [{ scale: 0.98 }], opacity: 0.8 },
});
