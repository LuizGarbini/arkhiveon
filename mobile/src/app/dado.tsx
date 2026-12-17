import { useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { comentario, Rolador } from "@/components/rolador";
import { Tela } from "@/components/tela";
import { Texto } from "@/components/texto";
import { TopoModal } from "@/components/topo-modal";
import { ESPACO } from "@/theme/tokens";

export default function Dado() {
	const { width, height } = useWindowDimensions();
	const [valor, setValor] = useState<number | null>(null);
	return (
		<>
			<TopoModal titulo="Rolar d20" />
			<Tela semTopo centro>
				<View style={{ alignItems: "center", gap: ESPACO.xxl * 1.5 }}>
					<View
						accessibilityLiveRegion="polite"
						style={{ gap: ESPACO.sm, maxWidth: 320, minHeight: 88 }}
					>
						<Texto v="titulo" centro>
							{valor === null ? "Toque para rolar" : `Deu ${valor}`}
						</Texto>
						{valor !== null && (
							<Texto suave centro>
								{comentario(valor)}
							</Texto>
						)}
					</View>
					<Rolador
						tamanho={Math.min(width * 0.6, height * 0.34, 260)}
						valor={valor}
						onResultado={setValor}
					/>
				</View>
			</Tela>
		</>
	);
}
