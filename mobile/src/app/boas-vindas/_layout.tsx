import { Stack } from "expo-router";
import { useTema } from "@/theme/use-tema";

export default function BoasVindasLayout() {
	const { cores } = useTema();
	return (
		<Stack
			screenOptions={{
				headerShown: false,
				contentStyle: { backgroundColor: cores.fundo },
			}}
		>
			<Stack.Screen name="index" />
			<Stack.Screen name="ola" />
			<Stack.Screen name="perguntas" />
			<Stack.Screen
				name="preparando"
				options={{ animation: "fade", gestureEnabled: false }}
			/>
			<Stack.Screen name="rolagem" options={{ animation: "fade" }} />
			<Stack.Screen name="pronto" options={{ animation: "fade" }} />
		</Stack>
	);
}
