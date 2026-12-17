import { StyleSheet } from "react-native";
import { toque } from "@/lib/toque";
import { ESPACO, RAIO } from "@/theme/tokens";
import { useTema } from "@/theme/use-tema";
import { Texto } from "./texto";
import { Tocavel } from "./tocavel";

type Props = {
	texto: string;
	leitura?: string;
	/** Base da coluna na grade; sem ela, a ficha abraça o texto. */
	largura?: `${number}%`;
	marcada: boolean;
	onPress: () => void;
};

/** Escolha curta, para grades e filtros. */
export function Ficha({ texto, leitura, largura, marcada, onPress }: Props) {
	const { cores } = useTema();
	return (
		<Tocavel
			accessibilityRole="radio"
			accessibilityLabel={leitura ?? texto}
			accessibilityState={{ checked: marcada }}
			escala={0.95}
			onPress={() => {
				toque.leve();
				onPress();
			}}
			style={[
				estilos.ficha,
				largura
					? { flexBasis: largura, flexGrow: 1 }
					: { paddingHorizontal: ESPACO.lg },
				{
					backgroundColor: marcada ? cores.primariaSuave : cores.superficie,
					borderColor: marcada ? cores.primaria : cores.linha,
				},
			]}
		>
			<Texto
				v="ui"
				cor={marcada ? cores.primaria : cores.texto}
				numberOfLines={1}
			>
				{texto}
			</Texto>
		</Tocavel>
	);
}

const estilos = StyleSheet.create({
	ficha: {
		minHeight: 46,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: ESPACO.sm,
		borderRadius: RAIO.md,
		borderWidth: 1.5,
	},
});
