import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { Ficha } from "@/components/ficha";
import { LinhaRegistro, Vazio } from "@/components/lista-registros";
import { Tela } from "@/components/tela";
import { Texto } from "@/components/texto";
import { CATEGORIA, type Categoria, categoriasPorFoco } from "@/lib/categorias";
import { useMesa } from "@/lib/mesa";
import { ESPACO } from "@/theme/tokens";

export default function Grimorio() {
	const registros = useMesa((s) => s.registros);
	const foco = useMesa((s) => s.respostas.foco);
	const [filtro, setFiltro] = useState<Categoria | null>(null);
	const lista = filtro
		? registros.filter((r) => r.categoria === filtro)
		: registros;
	const total = (c: Categoria) =>
		registros.filter((r) => r.categoria === c).length;

	return (
		<Tela>
			<View style={{ gap: ESPACO.lg, flexGrow: 1 }}>
				<Texto v="titulo">Grimório</Texto>
				<ScrollView
					horizontal
					showsHorizontalScrollIndicator={false}
					style={{ marginHorizontal: -ESPACO.lg, flexGrow: 0 }}
					contentContainerStyle={{
						gap: ESPACO.sm,
						paddingHorizontal: ESPACO.lg,
					}}
				>
					<Ficha
						texto="Tudo"
						marcada={filtro === null}
						onPress={() => setFiltro(null)}
					/>
					{categoriasPorFoco(foco).map((c) => (
						<Ficha
							key={c}
							texto={
								total(c)
									? `${CATEGORIA[c].plural} ${total(c)}`
									: CATEGORIA[c].plural
							}
							marcada={filtro === c}
							onPress={() => setFiltro(c)}
						/>
					))}
				</ScrollView>
				{lista.length > 0 ? (
					<View style={{ gap: ESPACO.sm }}>
						{lista.map((r) => (
							<LinhaRegistro key={r.id} registro={r} />
						))}
					</View>
				) : (
					<Vazio
						titulo={
							filtro
								? `Nada em ${CATEGORIA[filtro].plural} ainda`
								: "O grimório está em branco"
						}
						texto="Anote uma coisa só. O resto da campanha vem atrás dela."
						acao={filtro ? CATEGORIA[filtro].novo : "Fazer a primeira anotação"}
						onPress={() =>
							router.push({
								pathname: "/registro",
								params: filtro ? { categoria: filtro } : {},
							})
						}
					/>
				)}
			</View>
		</Tela>
	);
}
