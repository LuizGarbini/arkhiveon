import { Check, type LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { toque } from "@/lib/toque";
import { ESPACO, RAIO } from "@/theme/tokens";
import { useTema } from "@/theme/use-tema";
import { Texto } from "./texto";
import { Tocavel } from "./tocavel";

type Props = {
	titulo: string;
	detalhe?: string;
	Icone?: LucideIcon;
	marcada: boolean;
	multipla?: boolean;
	onPress: () => void;
};

export function Opcao({
	titulo,
	detalhe,
	Icone,
	marcada,
	multipla = false,
	onPress,
}: Props) {
	const { cores } = useTema();
	return (
		<Tocavel
			accessibilityRole={multipla ? "checkbox" : "radio"}
			accessibilityState={{ checked: marcada }}
			onPress={() => {
				toque.leve();
				onPress();
			}}
			style={[
				estilos.cartao,
				{
					backgroundColor: marcada ? cores.primariaSuave : cores.superficie,
					borderColor: marcada ? cores.primaria : cores.linha,
				},
			]}
		>
			{Icone && (
				<Icone
					size={22}
					strokeWidth={2}
					color={marcada ? cores.primaria : cores.textoSuave}
				/>
			)}
			<View style={estilos.textos}>
				<Texto v="ui">{titulo}</Texto>
				{detalhe && (
					<Texto v="apoio" suave>
						{detalhe}
					</Texto>
				)}
			</View>
			<View
				style={[
					estilos.marca,
					{ borderRadius: multipla ? 7 : RAIO.total },
					marcada
						? { backgroundColor: cores.primaria, borderColor: cores.primaria }
						: { borderColor: cores.contorno },
				]}
			>
				{marcada && <Check size={14} strokeWidth={3} color={cores.fundo} />}
			</View>
		</Tocavel>
	);
}

const estilos = StyleSheet.create({
	cartao: {
		minHeight: 60,
		flexDirection: "row",
		alignItems: "center",
		gap: ESPACO.md,
		paddingHorizontal: ESPACO.lg,
		paddingVertical: ESPACO.md,
		borderRadius: RAIO.md,
		borderWidth: 1.5,
	},
	textos: { flex: 1, minWidth: 0, gap: 2 },
	marca: {
		width: 22,
		height: 22,
		flexShrink: 0,
		borderWidth: 1.5,
		alignItems: "center",
		justifyContent: "center",
	},
});
