import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { color } from "./theme";
import type { ZoomCommand } from "./vtt-zoom-bridge";

const controls = [
	{ command: "fit", label: "Enquadrar mapa", icon: "expand-outline" },
	{ command: "out", label: "Diminuir zoom", icon: "remove" },
	{ command: "reset", label: "Redefinir zoom para 100%", icon: null },
	{ command: "in", label: "Aumentar zoom", icon: "add" },
] as const;

export function VttZoomBar({
	percent,
	onReady,
	onCommand,
}: {
	percent: number;
	onReady: () => void;
	onCommand: (command: ZoomCommand) => void;
}) {
	useEffect(() => {
		onReady();
	}, [onReady]);

	return (
		<View style={styles.bar}>
			{controls.map(({ command, label, icon }) => {
				const disabled =
					(command === "out" && percent <= 10) ||
					(command === "in" && percent >= 500);
				return (
					<Pressable
						key={command}
						accessibilityRole="button"
						accessibilityLabel={
							icon ? label : `Zoom atual ${percent}%. ${label}`
						}
						accessibilityState={{ disabled }}
						disabled={disabled}
						onPress={() => onCommand(command)}
						style={({ pressed }) => [
							styles.button,
							pressed && styles.pressed,
							disabled && styles.disabled,
						]}
					>
						{icon ? (
							<Ionicons name={icon} size={20} color={color.foreground} />
						) : (
							<Text style={styles.percent}>{percent}%</Text>
						)}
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
		alignItems: "center",
		padding: 4,
		gap: 4,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: color.border,
		backgroundColor: color.card,
	},
	button: {
		minWidth: 48,
		minHeight: 46,
		paddingHorizontal: 9,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: 10,
	},
	pressed: {
		backgroundColor: color.primaryMuted,
		transform: [{ scale: 0.98 }],
	},
	disabled: { opacity: 0.45 },
	percent: {
		color: color.foreground,
		fontSize: 14,
		fontWeight: "600",
		fontVariant: ["tabular-nums"],
	},
});
