import { Tabs } from "expo-router/js-tabs";
import { BarraAbas } from "@/components/barra-abas";

export default function AbasLayout() {
	return (
		<Tabs
			screenOptions={{ headerShown: false }}
			tabBar={(props) => <BarraAbas {...props} />}
		>
			<Tabs.Screen name="index" />
			<Tabs.Screen name="grimorio" />
			<Tabs.Screen name="sessoes" />
			<Tabs.Screen name="perfil" />
		</Tabs>
	);
}
