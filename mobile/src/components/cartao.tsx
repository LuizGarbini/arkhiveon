import type { ReactNode } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { ESPACO, RAIO } from "@/theme/tokens";
import { useTema } from "@/theme/use-tema";

/** Superfície preenchida, sem borda: o contraste com o fundo separa. */
export function Cartao({
	children,
	style,
}: {
	children: ReactNode;
	style?: StyleProp<ViewStyle>;
}) {
	const { cores } = useTema();
	return (
		<View
			style={[
				{
					backgroundColor: cores.superficie2,
					borderRadius: RAIO.lg,
					padding: ESPACO.lg,
				},
				style,
			]}
		>
			{children}
		</View>
	);
}
