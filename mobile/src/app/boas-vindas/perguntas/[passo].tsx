import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Botao } from "@/components/botao";
import {
	PassoFoco,
	PassoPapel,
	PassoRitmo,
	PassoSistema,
	PassoTexto,
} from "@/components/passos-respostas";
import { Tela } from "@/components/tela";
import { useMesa } from "@/lib/mesa";
import {
	ehPasso,
	limparNome,
	type Passo,
	passosPara,
	respondido,
} from "@/lib/passos";

export default function Pergunta() {
	const { passo } = useLocalSearchParams<{ passo: string }>();
	const respostas = useMesa((s) => s.respostas);
	const responder = useMesa((s) => s.responder);
	if (!ehPasso(passo)) return <Redirect href="/boas-vindas" />;

	const passos = passosPara(respostas.papel);
	const proximo = passos[passos.indexOf(passo) + 1];
	const podeSeguir = respondido(passo, respostas);

	function seguir() {
		if (!podeSeguir) return;
		if (
			passo === "nome" ||
			passo === "mundo" ||
			passo === "campanha" ||
			passo === "personagem"
		) {
			responder({ [passo]: limparNome(respostas[passo]) });
		}
		if (proximo)
			router.push({
				pathname: "/boas-vindas/perguntas/[passo]",
				params: { passo: proximo },
			});
		else router.push("/boas-vindas/preparando");
	}

	return (
		<Tela
			semTopo
			rodape={
				<Botao
					titulo={proximo ? "Continuar" : "Montar minha mesa"}
					desativado={!podeSeguir}
					onPress={seguir}
				/>
			}
		>
			<Resposta passo={passo} onEnviar={seguir} />
		</Tela>
	);
}

function Resposta({ passo, onEnviar }: { passo: Passo; onEnviar: () => void }) {
	switch (passo) {
		case "papel":
			return <PassoPapel />;
		case "sistema":
			return <PassoSistema />;
		case "foco":
			return <PassoFoco />;
		case "ritmo":
			return <PassoRitmo />;
		default:
			return <PassoTexto passo={passo} onEnviar={onEnviar} />;
	}
}
