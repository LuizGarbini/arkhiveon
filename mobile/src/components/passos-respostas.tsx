import {
	CalendarOff,
	Dices,
	Eye,
	type LucideIcon,
	Search,
	Swords,
	UserRound,
} from "lucide-react-native";
import { useDeferredValue, useState } from "react";
import { StyleSheet, View } from "react-native";
import { DIAS, HORAS } from "@/lib/agenda";
import { CATEGORIA, CATEGORIAS } from "@/lib/categorias";
import { type Papel, useMesa } from "@/lib/mesa";
import { NOME_MAX, outraIdeia } from "@/lib/passos";
import { buscarSistemas, sistemaPorValor } from "@/lib/sistemas";
import { ESPACO } from "@/theme/tokens";
import { useTema } from "@/theme/use-tema";
import { Botao } from "./botao";
import { Campo } from "./campo";
import { Ficha } from "./ficha";
import { Opcao } from "./opcao";
import { Texto } from "./texto";

const CAMPOS = {
	nome: { rotulo: "Seu nome ou apelido", exemplo: "Ex.: Lia", ajuda: null },
	mundo: {
		rotulo: "Nome do mundo",
		exemplo: "Ex.: Valdória",
		ajuda:
			"O mundo guarda a lore e as facções. Várias campanhas podem viver nele.",
	},
	campanha: {
		rotulo: "Nome da campanha",
		exemplo: "Ex.: O Farol Apagado",
		ajuda: "Dá para mudar depois, e criar outras.",
	},
	personagem: {
		rotulo: "Nome do personagem",
		exemplo: "Ex.: Íris Mão-de-Corvo",
		ajuda: "A ficha completa vem depois. Agora basta um nome.",
	},
} as const;

export function PassoTexto({
	passo,
	onEnviar,
}: {
	passo: keyof typeof CAMPOS;
	onEnviar: () => void;
}) {
	const valor = useMesa((s) => s.respostas[passo]);
	const responder = useMesa((s) => s.responder);
	const campo = CAMPOS[passo];
	return (
		<View style={{ gap: ESPACO.lg }}>
			<Campo
				autoFocus
				rotulo={campo.rotulo}
				placeholder={campo.exemplo}
				value={valor}
				maxLength={NOME_MAX}
				autoCapitalize="words"
				autoCorrect={false}
				autoComplete={passo === "nome" ? "name-given" : "off"}
				returnKeyType="next"
				submitBehavior="submit"
				onChangeText={(texto) => responder({ [passo]: texto })}
				onSubmitEditing={onEnviar}
			/>
			{campo.ajuda && (
				<Texto v="apoio" suave>
					{campo.ajuda}
				</Texto>
			)}
			{passo !== "nome" && (
				<View style={{ alignItems: "flex-start" }}>
					<Botao
						tipo="secundario"
						Icone={Dices}
						titulo="Sortear um nome"
						onPress={() => responder({ [passo]: outraIdeia(passo, valor) })}
					/>
				</View>
			)}
		</View>
	);
}

const PAPEIS: {
	papel: Papel;
	titulo: string;
	detalhe: string;
	Icone: LucideIcon;
}[] = [
	{
		papel: "mestre",
		titulo: "Eu mestro",
		detalhe: "Preparo a história e conduzo a mesa",
		Icone: Eye,
	},
	{
		papel: "jogador",
		titulo: "Eu jogo",
		detalhe: "Tenho personagem e anoto o que acontece",
		Icone: UserRound,
	},
	{
		papel: "ambos",
		titulo: "Faço os dois",
		detalhe: "Depende do dia e da mesa",
		Icone: Swords,
	},
];

export function PassoPapel() {
	const papel = useMesa((s) => s.respostas.papel);
	const responder = useMesa((s) => s.responder);
	return (
		<View style={estilos.lista} accessibilityRole="radiogroup">
			{PAPEIS.map((p) => (
				<Opcao
					key={p.papel}
					titulo={p.titulo}
					detalhe={p.detalhe}
					Icone={p.Icone}
					marcada={papel === p.papel}
					onPress={() => responder({ papel: p.papel })}
				/>
			))}
		</View>
	);
}

export function PassoSistema() {
	const { cores } = useTema();
	const escolhido = useMesa((s) => s.respostas.sistema);
	const responder = useMesa((s) => s.responder);
	const [busca, setBusca] = useState("");
	const termo = useDeferredValue(busca).trim();
	const achados = buscarSistemas(termo);
	const atual = sistemaPorValor(escolhido);
	// quem veio da busca continua visível depois de limpar o campo
	const lista =
		atual && !termo && !achados.includes(atual) ? [atual, ...achados] : achados;

	return (
		<View style={estilos.lista}>
			<View>
				<Campo
					rotulo="Buscar entre todos os sistemas"
					placeholder="Ex.: Daggerheart"
					value={busca}
					onChangeText={setBusca}
					autoCorrect={false}
					returnKeyType="search"
					style={{ paddingEnd: 48 }}
				/>
				<View style={estilos.lupa} pointerEvents="none">
					<Search size={20} strokeWidth={2} color={cores.textoSuave} />
				</View>
			</View>
			<View style={estilos.lista} accessibilityRole="radiogroup">
				{lista.map((s) => (
					<Opcao
						key={s.value}
						titulo={s.nome}
						detalhe={s.chamada}
						marcada={escolhido === s.value}
						onPress={() => responder({ sistema: s.value })}
					/>
				))}
			</View>
			{lista.length === 0 && (
				<View style={{ gap: ESPACO.lg, paddingTop: ESPACO.sm }}>
					<Texto suave>
						{`Não temos ficha pronta para “${termo}”. O modo genérico serve para qualquer sistema.`}
					</Texto>
					<Botao
						tipo="secundario"
						titulo="Usar o genérico"
						onPress={() => {
							responder({ sistema: "generic" });
							setBusca("");
						}}
					/>
				</View>
			)}
		</View>
	);
}

export function PassoFoco() {
	const foco = useMesa((s) => s.respostas.foco);
	const responder = useMesa((s) => s.responder);
	return (
		<View style={estilos.lista}>
			<Texto v="apoio" suave>
				Marque quantos quiser. Eles vêm primeiro na sua tela inicial.
			</Texto>
			{CATEGORIAS.map((c) => {
				const marcada = foco.includes(c);
				return (
					<Opcao
						key={c}
						multipla
						titulo={CATEGORIA[c].dor}
						Icone={CATEGORIA[c].Icone}
						marcada={marcada}
						onPress={() =>
							responder({
								foco: marcada ? foco.filter((f) => f !== c) : [...foco, c],
							})
						}
					/>
				);
			})}
		</View>
	);
}

export function PassoRitmo() {
	const ritmo = useMesa((s) => s.respostas.ritmo);
	const responder = useMesa((s) => s.responder);
	const fixo = ritmo?.tipo === "fixo" ? ritmo : null;
	return (
		<View style={{ gap: ESPACO.xl }}>
			<View style={{ gap: ESPACO.md }}>
				<Texto v="ui">Dia da semana</Texto>
				<View style={estilos.grade} accessibilityRole="radiogroup">
					{DIAS.map((d, dia) => (
						<Ficha
							key={d.curto}
							texto={d.curto}
							leitura={d.longo}
							largura="22%"
							marcada={fixo?.dia === dia}
							onPress={() =>
								responder({
									ritmo: { tipo: "fixo", dia, hora: fixo?.hora ?? 20 },
								})
							}
						/>
					))}
				</View>
			</View>
			{fixo && (
				<View style={{ gap: ESPACO.md }}>
					<Texto v="ui">Horário</Texto>
					<View style={estilos.grade} accessibilityRole="radiogroup">
						{HORAS.map((hora) => (
							<Ficha
								key={hora}
								texto={`${hora}h`}
								leitura={`${hora} horas`}
								largura="30%"
								marcada={fixo.hora === hora}
								onPress={() => responder({ ritmo: { ...fixo, hora } })}
							/>
						))}
					</View>
				</View>
			)}
			<Opcao
				titulo="Não temos dia fixo"
				detalhe="Marcamos quando dá"
				Icone={CalendarOff}
				marcada={ritmo?.tipo === "livre"}
				onPress={() => responder({ ritmo: { tipo: "livre" } })}
			/>
		</View>
	);
}

const estilos = StyleSheet.create({
	lista: { gap: ESPACO.md },
	lupa: { position: "absolute", end: ESPACO.lg, bottom: 18 },
	grade: { flexDirection: "row", flexWrap: "wrap", gap: ESPACO.sm },
});
