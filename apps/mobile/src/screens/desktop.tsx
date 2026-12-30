import { ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { webOrigin } from "../backend";
import { useCampaign } from "../campaign";
import type { IconName } from "../entities";
import { Icon } from "../icon";
import { useNav } from "../navigation";
import { color, gutter, text } from "../theme";
import { Button, IconButton, useToast } from "../ui";

const master: Limit[] = [
	{
		icon: "RpgMap",
		title: "Montar cenas",
		detail: "Paredes, portas, névoa e luz do mapa",
	},
];
const everyone: Limit[] = [
	{
		icon: "OwnRuler",
		title: "Régua e desenhos",
		detail: "Medir distância e marcar o mapa",
	},
	{
		icon: "OwnSound",
		title: "Som da mesa",
		detail: "Ambiente e música pelo Spotify",
	},
	{
		icon: "RpgQuest",
		title: "Montar o modelo da ficha",
		detail: "Escolher campos e a ordem dos blocos",
	},
	{
		icon: "RpgTome",
		title: "Ficha em PDF",
		detail: "Baixar para imprimir ou guardar",
	},
];

interface Limit {
	icon: IconName;
	title: string;
	detail: string;
}

/** O que o celular não faz bem, dito antes de a pessoa procurar à toa. */
export function DesktopScreen() {
	const nav = useNav();
	const toast = useToast();
	const insets = useSafeAreaInsets();
	const { active, isStaff } = useCampaign();
	const path = active ? `/campaigns/${active.id}/vtt` : "/dashboard";
	const limits = isStaff ? [...master, ...everyone] : everyone;
	return (
		<View
			style={[
				styles.screen,
				{ paddingTop: insets.top + 4, paddingBottom: insets.bottom + 8 },
			]}
		>
			<View style={styles.back}>
				<IconButton
					icon="chevron-back"
					label="Voltar"
					onPress={() => nav.goBack()}
				/>
			</View>
			<ScrollView contentContainerStyle={styles.content}>
				<Text accessibilityRole="header" style={text.title}>
					Melhor no computador
				</Text>
				<Text style={[text.body, styles.lead]}>
					Estas partes pedem tela grande e mouse. Elas ficam no site, com a
					mesma conta.
				</Text>
				{limits.map((limit) => (
					<View accessible key={limit.title} style={styles.row}>
						<Icon color={color.mutedForeground} name={limit.icon} size={22} />
						<View style={styles.flex}>
							<Text style={text.strong}>{limit.title}</Text>
							<Text style={text.small}>{limit.detail}</Text>
						</View>
					</View>
				))}
			</ScrollView>
			<View style={styles.actions}>
				<Button
					label="Enviar o link para mim"
					onPress={() =>
						void Share.share({ message: `${webOrigin}${path}` }).catch(
							toast.fail,
						)
					}
				/>
				<Button
					label="Abrir aqui mesmo assim"
					onPress={() =>
						nav.replace("Web", {
							path,
							title: active ? "Mesa" : "Arkhiveon",
							fullScreen: Boolean(active),
						})
					}
					variant="quiet"
				/>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0, gap: 2 },
	screen: { flex: 1, backgroundColor: color.background },
	back: { paddingHorizontal: gutter - 12 },
	content: { paddingHorizontal: gutter, paddingTop: 10, paddingBottom: 20 },
	lead: { marginTop: 8, marginBottom: 12, color: color.mutedForeground },
	row: {
		minHeight: 68,
		paddingVertical: 12,
		flexDirection: "row",
		alignItems: "center",
		gap: 14,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	actions: { gap: 4, paddingHorizontal: gutter, paddingTop: 10 },
});
