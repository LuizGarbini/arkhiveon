import type { RouteProp } from "@react-navigation/native";
import { getDocumentAsync } from "expo-document-picker";
import { File } from "expo-file-system";
import { useState } from "react";
import { Text } from "react-native";
import { parseCrisCharacterJson } from "@/lib/ordem/cris-importer";
import type { Character } from "@/lib/store/types";
import { useCampaign } from "../campaign";
import { useEntity, useSaveEntity } from "../data";
import { Choices, TextField } from "../fields";
import { type StackParams, useNav } from "../navigation";
import { text } from "../theme";
import { Button, Empty, SheetFrame, useToast } from "../ui";

/** Copia a ficha inteira para outra campanha que esta pessoa mestra. */
export function CopyCharacterScreen({
	route,
}: {
	route: RouteProp<StackParams, "CopyCharacter">;
}) {
	const nav = useNav();
	const toast = useToast();
	const { campaigns, active } = useCampaign();
	const { entity: character } = useEntity("character", route.params.id);
	const { copyTo } = useSaveEntity();
	// Criar ficha é de quem mestra: nas outras mesas o servidor recusaria.
	const targets = campaigns.filter(
		(campaign) =>
			campaign.id !== active?.id &&
			(campaign.myRole === "owner" || campaign.myRole === "editor"),
	);
	const [chosen, setChosen] = useState("");
	const [busy, setBusy] = useState(false);
	const target =
		targets.find((campaign) => campaign.id === chosen) ??
		(targets.length === 1 ? targets[0] : undefined);
	if (!character) return null;
	if (targets.length === 0)
		return (
			<Empty
				icon="copy-outline"
				title="Nenhuma outra campanha"
				message="Dá para copiar para campanhas em que você é mestre ou co-mestre."
			/>
		);

	async function copy(source: Character) {
		if (!target) return;
		setBusy(true);
		try {
			await copyTo(source, target);
			toast.show(`Cópia criada em ${target.name}.`);
			nav.goBack();
		} catch (error) {
			toast.fail(error);
			setBusy(false);
		}
	}

	return (
		<SheetFrame title={`Copiar ${character.characterName}`}>
			<Choices
				label="Para qual campanha"
				onChange={setChosen}
				options={targets.map(({ id, name }) => ({ value: id, label: name }))}
				value={target?.id ?? ""}
			/>
			<Text style={text.small}>
				Vai a ficha inteira, com itens, magias e retrato. Família e ligações com
				o mundo não vão junto, porque só existem nesta campanha. A ficha
				original não muda.
			</Text>
			<Button
				busy={busy}
				disabled={!target}
				label="Criar cópia"
				onPress={() => void copy(character)}
			/>
		</SheetFrame>
	);
}

/** Cria a ficha a partir do arquivo que o C.R.I.S. exporta. */
export function ImportCrisScreen() {
	const nav = useNav();
	const toast = useToast();
	const { create } = useSaveEntity();
	const [json, setJson] = useState("");
	const [busy, setBusy] = useState(false);

	async function bring(source: string) {
		let values: Partial<Character>;
		try {
			values = parseCrisCharacterJson(JSON.parse(source));
		} catch {
			toast.show("Este não parece ser um arquivo do C.R.I.S.");
			return;
		}
		setBusy(true);
		try {
			const id = await create("character", { ...values });
			toast.show(`${values.characterName || "Agente"} entrou na campanha.`);
			nav.popToTop();
			nav.navigate("Sheet", { id });
		} catch (error) {
			toast.fail(error);
			setBusy(false);
		}
	}

	async function choose() {
		try {
			const picked = await getDocumentAsync({
				type: ["application/json", "text/plain"],
				copyToCacheDirectory: true,
			});
			const file = picked.assets?.[0];
			if (picked.canceled || !file) return;
			await bring(await new File(file.uri).text());
		} catch (error) {
			toast.fail(error);
		}
	}

	return (
		<SheetFrame title="Importar do C.R.I.S.">
			<Text style={text.small}>
				No C.R.I.S., exporte o agente em JSON. Depois escolha o arquivo aqui ou
				cole o conteúdo.
			</Text>
			<Button
				busy={busy}
				icon="document-attach-outline"
				label="Escolher arquivo"
				onPress={() => void choose()}
				variant="soft"
			/>
			<TextField
				autoCapitalize="none"
				autoCorrect={false}
				label="Ou cole o conteúdo"
				long
				maxHeight={120}
				onChange={setJson}
				placeholder={'{"nome": "Agatha", "nex": 20}'}
				value={json}
			/>
			<Button
				busy={busy}
				disabled={json.trim() === ""}
				label="Importar"
				onPress={() => void bring(json)}
			/>
		</SheetFrame>
	);
}
