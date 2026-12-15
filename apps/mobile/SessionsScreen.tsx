import Ionicons from "@expo/vector-icons/Ionicons";
import { useDeferredValue, useMemo, useState } from "react";
import {
	ActivityIndicator,
	FlatList,
	Pressable,
	StyleSheet,
	Text,
	TextInput,
	View,
} from "react-native";
import {
	filterSessionPreviews,
	type SessionsSnapshot,
} from "./sessions-bridge";
import { color } from "./theme";

export function SessionsScreen({
	snapshot,
	onOpen,
	onCreate,
	onManage,
}: {
	snapshot: SessionsSnapshot;
	onOpen: (id: string) => void;
	onCreate: () => void;
	onManage: () => void;
}) {
	const [search, setSearch] = useState("");
	const deferredSearch = useDeferredValue(search);
	const filtered = useMemo(
		() => filterSessionPreviews(snapshot.sessions, deferredSearch),
		[snapshot.sessions, deferredSearch],
	);

	return (
		<View style={styles.screen}>
			<FlatList
				data={filtered}
				keyExtractor={(session) => session.id}
				keyboardShouldPersistTaps="handled"
				keyboardDismissMode="on-drag"
				contentContainerStyle={styles.list}
				ListHeaderComponent={
					<View style={styles.header}>
						<View style={styles.titleRow}>
							<View style={styles.copy}>
								<Text accessibilityRole="header" style={styles.title}>
									Sessões
								</Text>
								<Text style={styles.subtitle}>Crônicas da campanha</Text>
							</View>
							<Pressable
								accessibilityRole="button"
								accessibilityLabel="Gerenciar sessões"
								onPress={onManage}
								style={({ pressed }) => [
									styles.iconButton,
									pressed && styles.pressed,
								]}
							>
								<Ionicons
									name="ellipsis-horizontal"
									size={22}
									color={color.foreground}
								/>
							</Pressable>
						</View>
						{snapshot.status === "ready" ? (
							<>
								<Pressable
									accessibilityRole="button"
									onPress={onCreate}
									style={({ pressed }) => [
										styles.action,
										pressed && styles.pressed,
									]}
								>
									<Ionicons name="add" size={19} color={color.primary} />
									<Text style={styles.actionLabel}>Nova sessão</Text>
								</Pressable>
								<View style={styles.search}>
									<Ionicons
										name="search"
										size={18}
										color={color.mutedForeground}
									/>
									<TextInput
										accessibilityLabel="Buscar por título ou resumo"
										autoCapitalize="none"
										onChangeText={setSearch}
										placeholder="Buscar por título ou resumo"
										placeholderTextColor={color.mutedForeground}
										returnKeyType="search"
										value={search}
										style={styles.input}
									/>
								</View>
							</>
						) : null}
					</View>
				}
				ListEmptyComponent={
					<View style={styles.empty}>
						{snapshot.status === "loading" ? (
							<ActivityIndicator
								color={color.primary}
								accessibilityLabel="Carregando sessões"
							/>
						) : (
							<Text
								accessibilityLiveRegion="polite"
								style={styles.emptyMessage}
							>
								{snapshot.status === "error"
									? "Não foi possível carregar as sessões. Abra o gerenciamento para tentar novamente."
									: deferredSearch.trim()
										? "Nenhuma sessão encontrada para esta busca."
										: "A campanha ainda não tem sessões registradas."}
							</Text>
						)}
					</View>
				}
				renderItem={({ item }) => (
					<Pressable
						accessibilityRole="button"
						onPress={() => onOpen(item.id)}
						style={({ pressed }) => [styles.card, pressed && styles.pressed]}
					>
						<View style={styles.cardTop}>
							<View style={styles.copy}>
								<Text style={styles.number}>SESSÃO #{item.number || "?"}</Text>
								<Text style={styles.cardTitle}>
									{item.title || "Sem título"}
								</Text>
							</View>
							<Ionicons
								name="chevron-forward"
								size={18}
								color={color.mutedForeground}
							/>
						</View>
						{item.date || item.duration ? (
							<Text style={styles.subtitle}>
								{[item.date, item.duration].filter(Boolean).join(" · ")}
							</Text>
						) : null}
						<Text numberOfLines={3} style={styles.summary}>
							{item.summary || "Nenhum resumo registrado."}
						</Text>
					</Pressable>
				)}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { ...StyleSheet.absoluteFill, backgroundColor: color.background },
	list: {
		width: "100%",
		maxWidth: 680,
		alignSelf: "center",
		padding: 16,
		gap: 10,
	},
	header: { gap: 16, paddingTop: 6, paddingBottom: 8 },
	titleRow: { flexDirection: "row", alignItems: "center", gap: 12 },
	copy: { flex: 1, minWidth: 0, gap: 4 },
	title: {
		color: color.foreground,
		fontSize: 34,
		fontWeight: "700",
		letterSpacing: -0.9,
	},
	subtitle: { color: color.mutedForeground, fontSize: 14 },
	iconButton: {
		width: 48,
		minHeight: 48,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: 14,
		backgroundColor: color.card,
	},
	action: {
		minHeight: 46,
		flexDirection: "row",
		alignItems: "center",
		alignSelf: "flex-start",
		paddingHorizontal: 14,
		gap: 7,
		borderRadius: 12,
		backgroundColor: color.primaryMuted,
	},
	actionLabel: { color: color.primary, fontSize: 15, fontWeight: "700" },
	search: {
		flexDirection: "row",
		minHeight: 48,
		alignItems: "center",
		gap: 10,
		paddingHorizontal: 14,
		borderWidth: 1,
		borderColor: color.border,
		borderRadius: 14,
		backgroundColor: color.card,
	},
	input: {
		flex: 1,
		minWidth: 0,
		minHeight: 46,
		color: color.foreground,
		fontSize: 16,
		paddingVertical: 8,
	},
	card: {
		gap: 10,
		padding: 16,
		borderRadius: 17,
		borderWidth: 1,
		borderColor: color.border,
		backgroundColor: color.card,
	},
	cardTop: { flexDirection: "row", alignItems: "center", gap: 12 },
	cardTitle: { color: color.foreground, fontSize: 18, fontWeight: "700" },
	number: {
		color: color.primary,
		fontSize: 11,
		fontWeight: "700",
		letterSpacing: 0.8,
		fontVariant: ["tabular-nums"],
	},
	summary: { color: color.foreground, fontSize: 14, lineHeight: 21 },
	pressed: { opacity: 0.78, transform: [{ scale: 0.98 }] },
	empty: { paddingHorizontal: 20, paddingVertical: 28, alignItems: "center" },
	emptyMessage: {
		textAlign: "center",
		color: color.mutedForeground,
		fontSize: 15,
		lineHeight: 22,
	},
});
