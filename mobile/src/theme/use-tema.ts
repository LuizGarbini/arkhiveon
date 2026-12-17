import { useColorScheme } from "react-native";
import { CORES, type Cores } from "./tokens";

export function useTema(): { cores: Cores; escuro: boolean } {
	const escuro = useColorScheme() === "dark";
	return { cores: escuro ? CORES.dark : CORES.light, escuro };
}
