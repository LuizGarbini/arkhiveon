import { useQueryClient } from "@tanstack/react-query";
import Constants from "expo-constants";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useState } from "react";
import {
	Alert,
	Linking,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { db } from "../backend";
import { useCampaign } from "../campaign";
import { roleNames } from "../campaign-data";
import { useEntities, useLibraryEnabled } from "../data";
import { TextField } from "../fields";
import { pickImage, sendImage } from "../images";
import { useNav } from "../navigation";
import { signOut, useProfile } from "../session";
import { color, gutter, text } from "../theme";
import {
	Avatar,
	Button,
	Card,
	MenuRow,
	ScreenHeader,
	Section,
	SheetFrame,
	Touchable,
	useToast,
} from "../ui";

export function AccountScreen() {
	const nav = useNav();
	const toast = useToast();
	const client = useQueryClient();
	const insets = useSafeAreaInsets();
	const { name, email, photo } = useProfile();
	const { active } = useCampaign();
	const library = useLibraryEnabled();
	const backup = useBackup();

	const leave = () =>
		Alert.alert("Sair da conta?", "Você vai precisar entrar de novo.", [
			{ text: "Cancelar", style: "cancel" },
			{
				text: "Sair",
				style: "destructive",
				onPress: () => void signOut().then(() => client.clear(), toast.fail),
			},
		]);

	return (
		<View style={styles.screen}>
			<ScreenHeader onBack={() => nav.goBack()} title="Conta" />
			<ScrollView
				contentContainerStyle={[
					styles.content,
					{ paddingBottom: insets.bottom + 24 },
				]}
			>
				<Touchable
					accessibilityLabel="Editar perfil"
					onPress={() => nav.navigate("Profile")}
				>
					<Card style={styles.me}>
						<Avatar name={name} round size={56} uri={photo} />
						<View style={styles.flex}>
							<Text numberOfLines={1} style={text.heading}>
								{name}
							</Text>
							<Text numberOfLines={1} style={text.small}>
								{email}
							</Text>
						</View>
						<Text style={styles.edit}>Editar</Text>
					</Card>
				</Touchable>

				{active ? (
					<Section title={active.name}>
						<View>
							<MenuRow
								detail={roleNames[active.myRole ?? "viewer"]}
								icon="RpgParty"
								label="Mesa e convites"
								onPress={() => nav.navigate("Campaign")}
							/>
							<MenuRow
								icon="RpgQuest"
								label="Missões e espólio"
								onPress={() => nav.navigate("Quests")}
							/>
							<MenuRow
								icon="RpgLineage"
								label="Árvore genealógica"
								onPress={() => nav.navigate("Family")}
							/>
							<MenuRow
								icon="RpgGallery"
								label="Imagens"
								onPress={() => nav.navigate("Images")}
							/>
							{library ? (
								<MenuRow
									icon="RpgLibrary"
									label="Biblioteca"
									onPress={() => nav.navigate("Library")}
								/>
							) : null}
							{active.system === "ordem" ? (
								<MenuRow
									detail="Ameaças e tokens"
									icon="skull"
									label="Arquivos Secretos"
									onPress={() => nav.navigate("SecretFiles")}
								/>
							) : null}
							<MenuRow
								detail="Espaço e registros do plano"
								icon="pie-chart"
								label="Consumo"
								onPress={() => nav.navigate("Usage")}
							/>
							<MenuRow
								detail="Fichas, sessões e mundo num arquivo"
								icon="download"
								label="Guardar uma cópia"
								onPress={() => void backup().catch(toast.fail)}
							/>
						</View>
					</Section>
				) : null}

				<View>
					<MenuRow
						detail="O que fica no site"
						icon="desktop-outline"
						label="Melhor no computador"
						onPress={() => nav.navigate("Desktop")}
					/>
					<MenuRow
						detail="Importar campanha e ajustes do site"
						icon="settings"
						label="Preferências"
						onPress={() =>
							nav.navigate("Web", { path: "/settings", title: "Preferências" })
						}
					/>
					<MenuRow
						external
						icon="logo-discord"
						label="Comunidade no Discord"
						onPress={() => void Linking.openURL("https://discord.gg/Fd4XEDYBP")}
					/>
					<MenuRow icon="log-out" label="Sair da conta" onPress={leave} />
				</View>
				<Text style={[text.label, styles.version]}>
					Arkhiveon {Constants.expoConfig?.version}
				</Text>
			</ScrollView>
		</View>
	);
}

/** O mesmo arquivo de cópia que o site exporta. */
function useBackup() {
	const { active } = useCampaign();
	const characters = useEntities("character");
	const sessions = useEntities("session");
	const npcs = useEntities("npc");
	const items = useEntities("item");
	const locations = useEntities("location");
	const lores = useEntities("lore");
	return async () => {
		const all = [characters, sessions, npcs, items, locations, lores];
		if (all.some((query) => query.data === undefined))
			throw new Error("A campanha ainda está carregando. Tente de novo.");
		const { data: activityLog } = await db()
			.from("activity_log")
			.select("*")
			.eq("campaign_id", active?.id ?? "")
			.order("created_at", { ascending: false })
			.limit(100);
		// Dia local: perto da meia-noite, o UTC já virou.
		const now = new Date();
		const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
			.map((part) => String(part).padStart(2, "0"))
			.join("-");
		const file = new File(Paths.cache, `arkhiveon-backup-${day}.json`);
		if (file.exists) file.delete();
		file.create();
		file.write(
			JSON.stringify(
				{
					version: 1,
					app: "arkhiveon",
					exportedAt: new Date().toISOString(),
					characters: characters.items,
					npcs: npcs.items,
					sessions: sessions.items,
					items: items.items,
					locations: locations.items,
					lores: lores.items,
					activityLog: activityLog ?? [],
				},
				null,
				2,
			),
		);
		await Sharing.shareAsync(file.uri, {
			mimeType: "application/json",
			UTI: "public.json",
		});
	};
}

/** Nome e foto que a mesa vê. */
export function ProfileScreen() {
	const nav = useNav();
	const toast = useToast();
	const profile = useProfile();
	const [name, setName] = useState(profile.name);
	const [busy, setBusy] = useState(false);

	async function save(data: Record<string, string>) {
		setBusy(true);
		try {
			const { error } = await db().auth.updateUser({ data });
			if (error) throw error;
			return true;
		} catch (error) {
			toast.fail(error);
			return false;
		} finally {
			setBusy(false);
		}
	}

	async function choosePhoto() {
		try {
			const image = await pickImage({ max: 256, square: true });
			if (!image) return;
			setBusy(true);
			const { url } = await sendImage(image, "table-photo");
			await save({ table_photo: "custom", table_photo_url: url });
		} catch (error) {
			toast.fail(error);
			setBusy(false);
		}
	}

	return (
		<SheetFrame title="Como a mesa vê você">
			<View style={styles.photo}>
				<Avatar name={name} round size={72} uri={profile.photo} />
				<View style={styles.photoActions}>
					<Button
						busy={busy}
						icon="image-outline"
						label={profile.photo ? "Trocar foto" : "Escolher foto"}
						onPress={() => void choosePhoto()}
						variant="soft"
					/>
					{profile.photo ? (
						<Button
							disabled={busy}
							label="Usar as iniciais"
							onPress={() => void save({ table_photo: "initials" })}
							variant="ghost"
						/>
					) : profile.googlePhoto ? (
						<Button
							disabled={busy}
							label="Usar a do Google"
							onPress={() => void save({ table_photo: "google" })}
							variant="ghost"
						/>
					) : null}
				</View>
			</View>
			<TextField
				autoComplete="name"
				label="Nome"
				maxLength={80}
				onChange={setName}
				value={name}
			/>
			<Button
				disabled={busy || name.trim() === "" || name === profile.name}
				label="Salvar nome"
				onPress={() =>
					void save({ name: name.trim(), full_name: name.trim() }).then(
						(saved) => {
							if (saved) nav.goBack();
						},
					)
				}
			/>
		</SheetFrame>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	screen: { flex: 1, backgroundColor: color.background },
	content: { gap: 22, paddingHorizontal: gutter },
	me: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14 },
	edit: { ...text.strong, color: color.mutedForeground },
	photo: { flexDirection: "row", alignItems: "center", gap: 14 },
	photoActions: { flex: 1, gap: 8 },
	version: { textAlign: "center" },
});
