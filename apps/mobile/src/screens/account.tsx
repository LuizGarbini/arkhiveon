import Ionicons from "@expo/vector-icons/Ionicons";
import { useQueryClient } from "@tanstack/react-query";
import Constants from "expo-constants";
import {
	Alert,
	Linking,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCampaign } from "../campaign";
import { systemName } from "../character";
import { useMembers } from "../data";
import type { IconName } from "../entities";
import { useNav } from "../navigation";
import { signOut, useSession, useUserId } from "../session";
import { color, gutter, text } from "../theme";
import {
	Avatar,
	Button,
	Card,
	IconButton,
	ScreenHeader,
	Section,
	Touchable,
	tap,
	useToast,
} from "../ui";

const roleNames: Record<string, string> = {
	owner: "Mestre",
	editor: "Co-mestre",
	viewer: "Jogador",
};

export function CampaignsScreen() {
	const nav = useNav();
	const { campaigns, active, select } = useCampaign();
	return (
		<ScrollView contentContainerStyle={styles.sheet} style={styles.sheetScreen}>
			<Text
				accessibilityRole="header"
				style={[text.heading, styles.sheetTitle]}
			>
				Suas campanhas
			</Text>
			{campaigns.map((campaign) => {
				const selected = campaign.id === active?.id;
				return (
					<Touchable
						key={campaign.id}
						accessibilityState={{ selected }}
						onPress={() => {
							tap();
							select(campaign.id);
							nav.goBack();
						}}
						style={styles.row}
					>
						<Avatar name={campaign.name} size={44} />
						<View style={styles.flex}>
							<Text numberOfLines={1} style={text.strong}>
								{campaign.name}
							</Text>
							<Text numberOfLines={1} style={text.small}>
								{roleNames[campaign.myRole ?? "viewer"]} ·{" "}
								{systemName(campaign.system)}
							</Text>
						</View>
						{selected ? (
							<Ionicons
								name="checkmark-circle"
								size={22}
								color={color.primary}
							/>
						) : null}
					</Touchable>
				);
			})}
			<Button
				icon="add"
				label="Nova campanha"
				onPress={() => {
					nav.goBack();
					nav.navigate("Web", { path: "/onboarding", title: "Nova campanha" });
				}}
				style={styles.sheetAction}
				variant="soft"
			/>
		</ScrollView>
	);
}

export function AccountScreen() {
	const nav = useNav();
	const toast = useToast();
	const client = useQueryClient();
	const insets = useSafeAreaInsets();
	const userId = useUserId();
	const { session } = useSession();
	const { active } = useCampaign();
	const members = useMembers();
	const meta = session?.user.user_metadata as
		| { name?: string; full_name?: string; avatar_url?: string }
		| undefined;
	const name = meta?.name ?? meta?.full_name ?? "";
	const email = session?.user.email ?? "";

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
				<Card style={styles.me}>
					<Avatar name={name || email} size={52} uri={meta?.avatar_url} />
					<View style={styles.flex}>
						<Text numberOfLines={1} style={text.heading}>
							{name || email}
						</Text>
						{name ? (
							<Text numberOfLines={1} style={text.small}>
								{email}
							</Text>
						) : null}
					</View>
					<IconButton
						icon="log-out-outline"
						label="Sair da conta"
						onPress={leave}
						tint={color.destructive}
					/>
				</Card>

				{active && members.data?.length ? (
					<Section title={`Mesa de ${active.name}`}>
						<View>
							{members.data.map((member) => {
								const label =
									member.display_name || member.email || "Participante";
								return (
									<View key={member.membership_id} style={styles.row}>
										<Avatar name={label} size={40} />
										<Text numberOfLines={1} style={[text.strong, styles.flex]}>
											{label}
											{member.user_id === userId ? " (você)" : ""}
										</Text>
										<Text style={text.small}>
											{roleNames[member.role] ?? member.role}
										</Text>
									</View>
								);
							})}
						</View>
					</Section>
				) : null}

				<Section title="Mais ferramentas">
					<View>
						{active ? (
							<>
								<Row
									icon="compass-outline"
									label="Missões"
									onPress={() =>
										nav.navigate("Web", { path: "/quests", title: "Missões" })
									}
								/>
								<Row
									icon="image-outline"
									label="Imagens"
									onPress={() =>
										nav.navigate("Web", { path: "/images", title: "Imagens" })
									}
								/>
							</>
						) : null}
						<Row
							icon="settings-outline"
							label="Configurações"
							onPress={() =>
								nav.navigate("Web", {
									path: "/settings",
									title: "Configurações",
								})
							}
						/>
						<Row
							external
							icon="logo-discord"
							label="Comunidade no Discord"
							onPress={() =>
								void Linking.openURL("https://discord.gg/Fd4XEDYBP")
							}
						/>
					</View>
				</Section>
				<Text style={[text.label, styles.version]}>
					Arkhiveon {Constants.expoConfig?.version}
				</Text>
			</ScrollView>
		</View>
	);
}

function Row({
	icon,
	label,
	onPress,
	external = false,
}: {
	icon: IconName;
	label: string;
	onPress: () => void;
	external?: boolean;
}) {
	return (
		<Touchable onPress={onPress} style={styles.row}>
			<Ionicons name={icon} size={21} color={color.primary} />
			<Text style={[text.body, styles.flex]}>{label}</Text>
			<Ionicons
				name={external ? "open-outline" : "chevron-forward"}
				size={17}
				color={color.mutedForeground}
			/>
		</Touchable>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	screen: { flex: 1, backgroundColor: color.background },
	content: { gap: 20, paddingHorizontal: gutter },
	me: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12 },
	row: {
		minHeight: 58,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	version: { textAlign: "center" },
	sheetScreen: { flex: 1, backgroundColor: color.card },
	sheet: { padding: gutter, paddingTop: 24, paddingBottom: 32 },
	sheetTitle: { paddingBottom: 6 },
	sheetAction: { marginTop: 16 },
});
