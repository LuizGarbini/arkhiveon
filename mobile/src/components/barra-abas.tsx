import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import {
	BookOpen,
	CalendarDays,
	House,
	type LucideIcon,
	Plus,
	UserRound,
} from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { toque } from "@/lib/toque";
import {
	ESPACO,
	IMPACTO,
	LARGURA_MAX,
	RAIO,
	SOBRE_IMPACTO,
} from "@/theme/tokens";
import { useTema } from "@/theme/use-tema";
import { Texto } from "./texto";
import { Tocavel } from "./tocavel";

const ABAS: Record<string, { nome: string; Icone: LucideIcon }> = {
	index: { nome: "Início", Icone: House },
	grimorio: { nome: "Grimório", Icone: BookOpen },
	sessoes: { nome: "Sessões", Icone: CalendarDays },
	perfil: { nome: "Perfil", Icone: UserRound },
};

export function BarraAbas({
	state,
	emitter,
	navigateToTab,
}: BottomTabBarProps) {
	const { cores } = useTema();
	const bordas = useSafeAreaInsets();
	const abas = state.routes.filter((r) => r.name in ABAS);

	const aba = (rota: (typeof abas)[number]) => {
		const { nome, Icone } = ABAS[rota.name];
		const ativa = state.routes[state.index].key === rota.key;
		const cor = ativa ? cores.primaria : cores.textoSuave;
		return (
			<Tocavel
				key={rota.key}
				accessibilityRole="tab"
				accessibilityLabel={nome}
				accessibilityState={{ selected: ativa }}
				escala={0.94}
				onPress={() => {
					const evento = emitter.emit({
						type: "tabPress",
						target: rota.key,
						canPreventDefault: true,
					});
					if (ativa || evento.defaultPrevented) return;
					toque.leve();
					navigateToTab(rota.key);
				}}
				style={estilos.aba}
			>
				<Icone
					size={24}
					strokeWidth={2}
					color={cor}
					fill={ativa ? cores.primariaSuave : "none"}
				/>
				<Texto
					v="legenda"
					cor={cor}
					numberOfLines={1}
					maxFontSizeMultiplier={1.2}
				>
					{nome}
				</Texto>
			</Tocavel>
		);
	};

	return (
		<View
			style={{
				backgroundColor: cores.fundo,
				borderTopWidth: StyleSheet.hairlineWidth,
				borderTopColor: cores.linha,
				paddingBottom: Math.max(bordas.bottom, ESPACO.sm),
			}}
		>
			<View style={estilos.barra} accessibilityRole="tablist">
				{abas.slice(0, 2).map(aba)}
				<View style={estilos.meio}>
					<Tocavel
						accessibilityLabel="Nova anotação"
						escala={0.92}
						onPress={() => {
							toque.medio();
							router.push("/registro");
						}}
						style={estilos.mais}
					>
						<LinearGradient
							colors={IMPACTO}
							start={{ x: 0, y: 0 }}
							end={{ x: 1, y: 1 }}
							style={StyleSheet.absoluteFill}
						/>
						{/* o View põe o ícone acima do gradiente também na web */}
						<View>
							<Plus size={26} strokeWidth={2.5} color={SOBRE_IMPACTO} />
						</View>
					</Tocavel>
				</View>
				{abas.slice(2).map(aba)}
			</View>
		</View>
	);
}

const estilos = StyleSheet.create({
	barra: {
		width: "100%",
		maxWidth: LARGURA_MAX,
		alignSelf: "center",
		flexDirection: "row",
		alignItems: "center",
		paddingTop: ESPACO.sm,
		paddingHorizontal: ESPACO.xs,
	},
	aba: {
		flex: 1,
		minHeight: 50,
		alignItems: "center",
		justifyContent: "center",
		gap: 3,
	},
	meio: { flex: 1, alignItems: "center" },
	mais: {
		width: 52,
		height: 52,
		borderRadius: RAIO.md + 2,
		overflow: "hidden",
		alignItems: "center",
		justifyContent: "center",
	},
});
