import { Image } from "expo-image";
import { useState } from "react";
import {
	FlatList,
	StyleSheet,
	Text,
	useWindowDimensions,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
	ARQUIVOS_SECRETOS_TOKENS,
	ORDEM_AMEACAS_SEED,
	type OrdemAmeaca,
} from "@/lib/ordem/presets";
import { publicSiteFile } from "../backend";
import { useNav } from "../navigation";
import { color, font, gutter, radius, text } from "../theme";
import { ScreenHeader, Segments, Touchable } from "../ui";

/** Cor de cada elemento do Outro Lado. */
const tints: Record<OrdemAmeaca["elemento"], string> = {
	Sangue: "hsl(352, 80%, 66%)",
	Morte: "hsl(240, 8%, 68%)",
	Conhecimento: "hsl(44, 88%, 64%)",
	Energia: "hsl(276, 86%, 74%)",
	Medo: "hsl(210, 30%, 86%)",
	Físico: "hsl(24, 44%, 66%)",
};

const columns = 3;
const gap = 10;

/** Ameaças e tokens que o site publica dos Arquivos Secretos de Ordem Paranormal. */
export function SecretFilesScreen() {
	const nav = useNav();
	const insets = useSafeAreaInsets();
	const { width } = useWindowDimensions();
	const [tab, setTab] = useState<"threats" | "tokens">("threats");
	const [open, setOpen] = useState<string | null>(null);
	const side = (width - gutter * 2 - gap * (columns - 1)) / columns;
	const padding = { paddingBottom: insets.bottom + 24 };
	return (
		<View style={styles.screen}>
			<ScreenHeader
				onBack={() => nav.goBack()}
				subtitle="Ordem Paranormal"
				title="Arquivos Secretos"
			/>
			<View style={styles.tabs}>
				<Segments
					onChange={setTab}
					options={[
						{
							value: "threats",
							label: `Ameaças · ${ORDEM_AMEACAS_SEED.length}`,
						},
						{
							value: "tokens",
							label: `Tokens · ${ARQUIVOS_SECRETOS_TOKENS.length}`,
						},
					]}
					value={tab}
				/>
			</View>
			{tab === "threats" ? (
				<FlatList
					key="threats"
					contentContainerStyle={[styles.list, padding]}
					data={ORDEM_AMEACAS_SEED}
					extraData={open}
					keyExtractor={(threat) => threat.id}
					renderItem={({ item }) => (
						<Threat
							expanded={open === item.id}
							onPress={() => setOpen(open === item.id ? null : item.id)}
							threat={item}
						/>
					)}
				/>
			) : (
				<FlatList
					key="tokens"
					columnWrapperStyle={styles.columns}
					contentContainerStyle={[styles.list, padding]}
					data={ARQUIVOS_SECRETOS_TOKENS}
					keyExtractor={(token) => token.id}
					numColumns={columns}
					renderItem={({ item }) => (
						<Touchable
							accessibilityLabel={`Ver ${item.name}`}
							onPress={() =>
								nav.navigate("Photo", {
									url: publicSiteFile(item.imageUrl),
									title: item.name,
								})
							}
							style={{ width: side }}
						>
							<Image
								contentFit="contain"
								source={publicSiteFile(item.imageUrl)}
								style={{ width: side, height: side }}
								transition={160}
							/>
							<Text
								maxFontSizeMultiplier={1.2}
								numberOfLines={2}
								style={[text.label, styles.tokenName]}
							>
								{item.name}
							</Text>
						</Touchable>
					)}
				/>
			)}
		</View>
	);
}

function Threat({
	threat,
	expanded,
	onPress,
}: {
	threat: OrdemAmeaca;
	expanded: boolean;
	onPress: () => void;
}) {
	const tint = tints[threat.elemento];
	return (
		<Touchable
			accessibilityState={{ expanded }}
			onPress={onPress}
			style={styles.threat}
		>
			<View style={styles.top}>
				<Image
					contentFit="contain"
					source={publicSiteFile(threat.imageUrl)}
					style={styles.portrait}
					transition={160}
				/>
				<View style={styles.flex}>
					<Text numberOfLines={2} style={text.strong}>
						{threat.name}
					</Text>
					<Text numberOfLines={1} style={text.small}>
						<Text style={{ color: tint }}>{threat.elemento}</Text>
						{` · ${threat.tipo}`}
					</Text>
				</View>
				<View style={styles.level}>
					<Text maxFontSizeMultiplier={1.1} style={styles.levelValue}>
						{threat.vd}
					</Text>
					<Text maxFontSizeMultiplier={1.1} style={text.label}>
						VD
					</Text>
				</View>
			</View>
			{expanded ? (
				<View style={styles.more}>
					<Text style={text.body}>{threat.description}</Text>
					<View style={styles.stats}>
						{[
							["Vida", threat.pv],
							["Defesa", threat.defesa],
							["Resistência", threat.rd],
						].map(([label, value]) => (
							<View key={label} style={styles.stat}>
								<Text style={text.number}>{value}</Text>
								<Text style={text.label}>{label}</Text>
							</View>
						))}
					</View>
					{threat.ataques.map((attack) => (
						<Text key={attack} style={text.body}>
							{attack}
						</Text>
					))}
				</View>
			) : null}
		</Touchable>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	screen: { flex: 1, backgroundColor: color.background },
	tabs: { paddingHorizontal: gutter, paddingBottom: 10 },
	list: { gap, paddingHorizontal: gutter },
	columns: { gap },
	tokenName: { textAlign: "center", marginTop: 4, marginBottom: 6 },
	threat: {
		gap: 12,
		padding: 12,
		borderRadius: radius.lg,
		backgroundColor: color.card,
	},
	top: { flexDirection: "row", alignItems: "center", gap: 12 },
	portrait: { width: 60, height: 60 },
	level: { minWidth: 44, alignItems: "center" },
	levelValue: {
		color: color.foreground,
		fontFamily: font.bold,
		fontSize: 18,
		fontVariant: ["tabular-nums"],
	},
	more: { gap: 12 },
	stats: { flexDirection: "row", gap: 8 },
	stat: {
		flex: 1,
		alignItems: "center",
		paddingVertical: 8,
		borderRadius: radius.md,
		backgroundColor: color.elevated,
	},
});
