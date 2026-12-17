import { Cinzel_700Bold } from "@expo-google-fonts/cinzel/700Bold";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useSyncExternalStore } from "react";
import { View } from "react-native";
import { useMesa } from "@/lib/mesa";
import { useTema } from "@/theme/use-tema";

void SplashScreen.preventAutoHideAsync();

export default function Raiz() {
	const { cores, escuro } = useTema();
	const [fontes, erroFontes] = useFonts({
		Cinzel_700Bold,
		Inter_400Regular,
		Inter_500Medium,
		Inter_600SemiBold,
		Inter_700Bold,
	});
	const carregado = useSyncExternalStore(
		useMesa.persist.onFinishHydration,
		useMesa.persist.hasHydrated,
		() => false,
	);
	const pronto = useMesa((s) => s.onboardingFeito);

	// sem a fonte o app ainda funciona: cai na do sistema em vez de travar na abertura
	if (!carregado || (!fontes && !erroFontes)) return null;

	const base = escuro ? DarkTheme : DefaultTheme;
	return (
		<ThemeProvider
			value={{
				...base,
				colors: {
					...base.colors,
					background: cores.fundo,
					card: cores.fundo,
					text: cores.texto,
					primary: cores.primaria,
					border: cores.linha,
				},
			}}
		>
			<View
				style={{ flex: 1, backgroundColor: cores.fundo }}
				onLayout={() => SplashScreen.hide()}
			>
				<StatusBar style={escuro ? "light" : "dark"} />
				<Stack
					screenOptions={{
						headerShown: false,
						contentStyle: { backgroundColor: cores.fundo },
					}}
				>
					<Stack.Protected guard={pronto} redirectTo="boas-vindas">
						<Stack.Screen name="(abas)" />
						<Stack.Screen name="registro" options={{ presentation: "modal" }} />
						<Stack.Screen name="dado" options={{ presentation: "modal" }} />
					</Stack.Protected>
					<Stack.Protected guard={!pronto} redirectTo="(abas)">
						<Stack.Screen name="boas-vindas" options={{ animation: "fade" }} />
					</Stack.Protected>
					<Stack.Screen name="conta" options={{ presentation: "modal" }} />
				</Stack>
			</View>
		</ThemeProvider>
	);
}
