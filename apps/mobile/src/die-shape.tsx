import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path, Polygon } from "react-native-svg";

/** Contorno e arestas de cada dado, num quadro de 48. */
const shapes: Record<number, { outline: string; edges: string }> = {
	4: { outline: "24,4 45,41 3,41", edges: "" },
	6: { outline: "7,7 41,7 41,41 7,41", edges: "" },
	8: { outline: "24,2 44,24 24,46 4,24", edges: "M4 24 L24 33 L44 24" },
	10: {
		outline: "24,2 45,20 45,28 24,46 3,28 3,20",
		edges: "M3 28 L11 31 L24 37 L37 31 L45 28",
	},
	12: {
		outline: "24,2 39,7 47,20 45,34 34,45 14,45 3,34 1,20 9,7",
		edges: "",
	},
	20: {
		outline: "24,2 43,13 43,35 24,46 5,35 5,13",
		edges: "M24 2 L11 32 L37 32 Z M5 35 L11 32 M43 35 L37 32 M24 46 L24 32",
	},
};

/** Silhueta do dado, atrás do número. */
export function DieShape({ faces, tint }: { faces: number; tint: string }) {
	const shape = shapes[faces];
	const paint = {
		fill: tint,
		fillOpacity: 0.16,
		stroke: tint,
		strokeWidth: 1.6,
		strokeLinejoin: "round" as const,
	};
	return (
		<View pointerEvents="none" style={StyleSheet.absoluteFill}>
			<Svg height="100%" viewBox="0 0 48 48" width="100%">
				{shape ? (
					<>
						<Polygon points={shape.outline} {...paint} />
						<Path
							d={shape.edges}
							fill="none"
							stroke={tint}
							strokeOpacity={0.35}
						/>
					</>
				) : (
					<>
						<Circle cx={24} cy={24} r={21} {...paint} />
						<Circle
							cx={24}
							cy={24}
							fill="none"
							r={16}
							stroke={tint}
							strokeOpacity={0.35}
						/>
					</>
				)}
			</Svg>
		</View>
	);
}
