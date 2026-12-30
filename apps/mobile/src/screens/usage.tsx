import { useQuery } from "@tanstack/react-query";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
	formatStorageBytes,
	isUsageBad,
	overLimitDaysRemaining,
	usageLevel,
	usageOfLimit,
	usagePercent,
} from "@/lib/storage/storage-context";
import { db } from "../backend";
import { useCampaign } from "../campaign";
import { countRecords, FREE_LIMIT } from "../data";
import { useNav } from "../navigation";
import { color, font, gutter, radius, text } from "../theme";
import { Card, Failure, MenuRow, ScreenHeader, Section, Skeleton } from "../ui";

interface Summary {
	payer_used: number;
	payer_limit: number;
	payer_plan: string;
	is_owner: boolean;
	campaign_used: number;
	campaign_pdfs: number;
	campaign_images: number;
	over_limit_since: string | null;
}

function useUsage() {
	const { active } = useCampaign();
	return useQuery({
		queryKey: ["usage", active?.id],
		enabled: active !== null,
		queryFn: async () => {
			const [summary, records] = await Promise.all([
				db().rpc("campaign_storage_summary", {
					p_campaign_id: active?.id ?? "",
				}),
				countRecords(active?.ownerId ?? ""),
			]);
			if (summary.error) throw summary.error;
			const data = summary.data as unknown;
			const row = (Array.isArray(data) ? data[0] : data) as Summary | null;
			if (!row)
				throw new Error("O consumo desta campanha não está disponível.");
			return {
				usedBytes: Number(row.payer_used),
				limitBytes: Number(row.payer_limit),
				overLimitSince: row.over_limit_since,
				campaign: Number(row.campaign_used),
				pdfs: Number(row.campaign_pdfs),
				images: Number(row.campaign_images),
				pro: row.payer_plan === "pro",
				owner: row.is_owner,
				records,
			};
		},
	});
}

/** Quanto do plano a mesa já usou: espaço de arquivos e registros. */
export function UsageScreen() {
	const nav = useNav();
	const insets = useSafeAreaInsets();
	const { active } = useCampaign();
	const query = useUsage();
	const usage = query.data;
	const bad = usage ? isUsageBad(usageLevel(usage)) : false;
	const days = usage ? overLimitDaysRemaining(usage.overLimitSince) : null;
	return (
		<View style={styles.screen}>
			<ScreenHeader
				onBack={() => nav.goBack()}
				subtitle={active?.name}
				title="Consumo"
			/>
			{query.isError && !usage ? (
				<Failure error={query.error} onRetry={() => void query.refetch()} />
			) : !usage ? (
				<View style={styles.content}>
					<Skeleton style={styles.skeleton} />
					<Skeleton style={styles.skeleton} />
				</View>
			) : (
				<ScrollView
					contentContainerStyle={[
						styles.content,
						{ paddingBottom: insets.bottom + 24 },
					]}
				>
					<Section
						aside={
							<Text style={text.label}>{usage.pro ? "Pro" : "Grátis"}</Text>
						}
						title={usage.owner ? "Suas mesas" : "Cota do mestre"}
					>
						<Card style={styles.card}>
							<Meter
								bad={bad}
								label="Armazenamento"
								percent={usagePercent(usage.usedBytes, usage.limitBytes)}
								value={usageOfLimit(usage)}
							/>
							{days !== null ? (
								<Text style={[text.small, styles.bad]}>
									Acima do limite: faltam {days} dias para liberar espaço.
								</Text>
							) : null}
							<Meter
								bad={!usage.pro && usage.records >= FREE_LIMIT}
								label="Registros"
								percent={
									usage.pro ? 0 : usagePercent(usage.records, FREE_LIMIT)
								}
								value={
									usage.pro
										? `${usage.records}, sem limite`
										: `${usage.records} de ${FREE_LIMIT}`
								}
							/>
							<Text style={text.small}>
								Fichas, sessões, NPCs, itens, lugares e histórias contam como
								registro.
							</Text>
						</Card>
					</Section>
					<Section title="Só esta mesa">
						<Card style={styles.card}>
							<Text style={styles.big}>
								{formatStorageBytes(usage.campaign)}
							</Text>
							<Line
								label="PDFs e capas"
								tint={color.primary}
								value={formatStorageBytes(usage.pdfs)}
							/>
							<Line
								label="Imagens"
								tint={color.foreground}
								value={formatStorageBytes(usage.images)}
							/>
						</Card>
					</Section>
					<MenuRow
						detail="Abre a página de planos do site"
						icon="diamond"
						label="Plano e assinatura"
						onPress={() =>
							nav.navigate("Web", { path: "/billing", title: "Plano" })
						}
					/>
				</ScrollView>
			)}
		</View>
	);
}

function Meter({
	label,
	value,
	percent,
	bad,
}: {
	label: string;
	value: string;
	percent: number;
	bad: boolean;
}) {
	return (
		<View
			accessible
			accessibilityLabel={`${label}: ${value}`}
			style={styles.meter}
		>
			<View style={styles.line}>
				<Text style={[text.body, styles.flex]}>{label}</Text>
				<Text style={[text.strong, bad && styles.bad]}>{value}</Text>
			</View>
			{percent > 0 ? (
				<View style={styles.track}>
					<View
						style={[
							styles.fill,
							{ width: `${Math.min(100, Math.max(2, percent))}%` },
							bad && styles.fillBad,
						]}
					/>
				</View>
			) : null}
		</View>
	);
}

function Line({
	label,
	value,
	tint,
}: {
	label: string;
	value: string;
	tint: string;
}) {
	return (
		<View style={styles.line}>
			<View style={[styles.dot, { backgroundColor: tint }]} />
			<Text style={[text.body, styles.flex]}>{label}</Text>
			<Text style={text.small}>{value}</Text>
		</View>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	screen: { flex: 1, backgroundColor: color.background },
	content: { gap: 22, paddingHorizontal: gutter, paddingTop: 4 },
	skeleton: { height: 130, borderRadius: radius.lg },
	card: { gap: 14, padding: 16 },
	meter: { gap: 8 },
	line: { flexDirection: "row", alignItems: "center", gap: 8 },
	track: {
		height: 7,
		overflow: "hidden",
		borderRadius: radius.pill,
		backgroundColor: color.muted,
	},
	fill: {
		height: "100%",
		borderRadius: radius.pill,
		backgroundColor: color.primary,
	},
	fillBad: { backgroundColor: color.destructive },
	bad: { color: color.destructive },
	big: { ...text.number, fontFamily: font.bold, fontSize: 28 },
	dot: { width: 9, height: 9, borderRadius: radius.pill },
});
