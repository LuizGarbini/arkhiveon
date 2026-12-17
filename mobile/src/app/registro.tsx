import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Botao } from "@/components/botao";
import { Campo } from "@/components/campo";
import { Ficha } from "@/components/ficha";
import { Tela } from "@/components/tela";
import { Texto } from "@/components/texto";
import { TopoModal } from "@/components/topo-modal";
import {
	CATEGORIA,
	type Categoria,
	categoriasPorFoco,
	ehCategoria,
} from "@/lib/categorias";
import { useMesa } from "@/lib/mesa";
import { limparNome, NOME_MAX, nomeValido } from "@/lib/passos";
import { toque } from "@/lib/toque";
import { ESPACO } from "@/theme/tokens";

/** Cria ou edita uma anotação. `id` edita; `categoria` só escolhe o tipo inicial. */
export default function RegistroModal() {
	const params = useLocalSearchParams<{ id?: string; categoria?: string }>();
	const foco = useMesa((s) => s.respostas.foco);
	const existente = useMesa((s) => s.registros.find((r) => r.id === params.id));
	const registrar = useMesa((s) => s.registrar);
	const editar = useMesa((s) => s.editarRegistro);
	const apagar = useMesa((s) => s.apagarRegistro);

	const opcoes = categoriasPorFoco(foco);
	const [categoria, setCategoria] = useState<Categoria>(
		existente?.categoria ??
			(ehCategoria(params.categoria) ? params.categoria : opcoes[0]),
	);
	const [titulo, setTitulo] = useState(existente?.titulo ?? "");
	const [nota, setNota] = useState(existente?.nota ?? "");
	const [confirmando, setConfirmando] = useState(false);
	const info = CATEGORIA[categoria];
	const valido = nomeValido(titulo);

	function fechar() {
		if (router.canGoBack()) router.back();
		else router.replace("/");
	}

	function salvar() {
		if (!valido) return;
		const dados = { categoria, titulo: limparNome(titulo), nota: nota.trim() };
		if (existente) editar(existente.id, dados);
		else registrar(dados);
		toque.sucesso();
		fechar();
	}

	return (
		<>
			<TopoModal titulo={existente ? "Editar anotação" : info.novo} />
			<Tela
				semTopo
				rodape={<Botao titulo="Salvar" desativado={!valido} onPress={salvar} />}
			>
				<View style={{ gap: ESPACO.xl }}>
					<View
						accessibilityRole="radiogroup"
						style={{ flexDirection: "row", flexWrap: "wrap", gap: ESPACO.sm }}
					>
						{opcoes.map((c) => (
							<Ficha
								key={c}
								largura="30%"
								texto={CATEGORIA[c].plural}
								marcada={categoria === c}
								onPress={() => setCategoria(c)}
							/>
						))}
					</View>
					<Campo
						autoFocus={!existente}
						rotulo="Nome"
						placeholder={info.exemplo}
						value={titulo}
						onChangeText={setTitulo}
						maxLength={NOME_MAX}
						returnKeyType="done"
					/>
					<Campo
						multiline
						rotulo="Notas (opcional)"
						placeholder="O que a mesa precisa lembrar?"
						value={nota}
						onChangeText={setNota}
					/>
					{existente && (
						<View style={{ gap: ESPACO.md }}>
							{confirmando && (
								<Texto v="apoio" suave>
									Apagar de vez? Não dá para desfazer.
								</Texto>
							)}
							<Botao
								tipo="secundario"
								titulo={confirmando ? "Sim, apagar" : "Apagar anotação"}
								onPress={() => {
									if (!confirmando) return setConfirmando(true);
									apagar(existente.id);
									fechar();
								}}
							/>
						</View>
					)}
				</View>
			</Tela>
		</>
	);
}
