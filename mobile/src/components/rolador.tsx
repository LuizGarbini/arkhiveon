import { useState } from "react";
import Animated, {
	Easing,
	useAnimatedStyle,
	useReducedMotion,
	useSharedValue,
	withSequence,
	withSpring,
	withTiming,
} from "react-native-reanimated";
import { toque } from "@/lib/toque";
import { D20 } from "./d20";
import { Tocavel } from "./tocavel";

const DURACAO = 950;

type Props = {
	tamanho: number;
	valor: number | null;
	/** Chamado quando o dado para. */
	onResultado: (valor: number) => void;
	/** No onboarding a primeira rolagem vale: não dá para rolar de novo. */
	travado?: boolean;
};

export function Rolador({
	tamanho,
	valor,
	onResultado,
	travado = false,
}: Props) {
	const [rolando, setRolando] = useState(false);
	const parado = useReducedMotion();
	const giro = useSharedValue(0);
	const altura = useSharedValue(0);
	const escala = useSharedValue(1);

	const estilo = useAnimatedStyle(() => ({
		transform: [
			{ translateY: altura.get() },
			{ rotate: `${giro.get()}deg` },
			{ scale: escala.get() },
		],
	}));

	function rolar() {
		if (rolando || travado) return;
		const resultado = 1 + Math.floor(Math.random() * 20);
		setRolando(true);
		toque.medio();
		if (!parado) {
			giro.set(0);
			giro.set(
				withTiming(1080, {
					duration: DURACAO,
					easing: Easing.out(Easing.cubic),
				}),
			);
			altura.set(
				withSequence(
					withTiming(-tamanho * 0.35, {
						duration: DURACAO * 0.4,
						easing: Easing.out(Easing.quad),
					}),
					withTiming(0, { duration: DURACAO * 0.6, easing: Easing.bounce }),
				),
			);
			escala.set(
				withSequence(
					withTiming(0.82, { duration: DURACAO * 0.5 }),
					withSpring(1, { damping: 9, stiffness: 160 }),
				),
			);
		}
		setTimeout(
			() => {
				setRolando(false);
				if (resultado === 1) toque.falha();
				else toque.sucesso();
				onResultado(resultado);
			},
			parado ? 0 : DURACAO,
		);
	}

	return (
		<Tocavel
			onPress={rolar}
			escala={0.95}
			disabled={rolando || travado}
			accessibilityLabel={
				valor === null ? "Rolar o d20" : `Deu ${valor}. Rolar de novo`
			}
			accessibilityState={{ busy: rolando, disabled: travado }}
		>
			<Animated.View style={estilo}>
				<D20 tamanho={tamanho} valor={rolando ? null : (valor ?? 20)} />
			</Animated.View>
		</Tocavel>
	);
}

/** O que o Mestre Vinte acha do resultado. */
export function comentario(valor: number): string {
	if (valor === 20) return "Vinte natural! Guarde esse dia.";
	if (valor === 1) return "Falha crítica. Toda boa história começa com uma.";
	if (valor >= 15) return "Bela rolagem. A mesa já respeita você.";
	if (valor >= 8) return "Passa no teste. Às vezes, é só disso que se precisa.";
	return "Hoje o dado está de mau humor. Acontece.";
}
