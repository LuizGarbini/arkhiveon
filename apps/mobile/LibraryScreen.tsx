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
	filterByTitle,
	libraryCountLabel,
} from "../../src/lib/library/library-search";
import type { LibrarySnapshot } from "./library-bridge";
import { color } from "./theme";

export function LibraryScreen({
	snapshot,
	onOpen,
	onRetry,
	onManage,
}: {
	snapshot: LibrarySnapshot;
	onOpen: (id: string) => void;
	onRetry: () => void;
	onManage: () => void;
}) {
	const [search, setSearch] = useState("");
	const query = useDeferredValue(search);
	const files = useMemo(
		() => filterByTitle(snapshot.files, query),
		[snapshot.files, query],
	);
	const ready = snapshot.status === "ready";
	const hasFiles = snapshot.files.length > 0;

	return (
		<View style={styles.screen}>
			<FlatList
				data={files}
				keyExtractor={(file) => file.id}
				keyboardDismissMode="on-drag"
				keyboardShouldPersistTaps="handled"
				contentContainerStyle={styles.list}
				ListHeaderComponent={
					<View style={styles.header}>
						<View style={styles.titleRow}>
							<View style={styles.copy}>
								<Text accessibilityRole="header" style={styles.title}>
									Biblioteca
								</Text>
								<Text style={styles.secondary}>PDFs da campanha</Text>
							</View>
							{ready && snapshot.canManage ? (
								<Pressable
									accessibilityRole="button"
									accessibilityLabel="Gerenciar PDFs"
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
							) : null}
						</View>
						{ready && hasFiles ? (
							<>
								<View style={styles.search}>
									<Ionicons
										name="search"
										size={18}
										color={color.mutedForeground}
									/>
									<TextInput
										accessibilityLabel="Buscar PDF pelo nome"
										autoCapitalize="none"
										onChangeText={setSearch}
										placeholder="Buscar PDF pelo nome"
										placeholderTextColor={color.mutedForeground}
										returnKeyType="search"
										style={styles.input}
										value={search}
									/>
								</View>
								<Text accessibilityLiveRegion="polite" style={styles.count}>
									{libraryCountLabel(
										files.length,
										snapshot.files.length,
										query,
									)}{" "}
									{hasFiles && snapshot.files.length === 1 ? "PDF" : "PDFs"}
								</Text>
							</>
						) : null}
					</View>
				}
				ListEmptyComponent={
					<View style={styles.empty}>
						{snapshot.status === "loading" ? (
							<ActivityIndicator
								accessibilityLabel="Carregando PDFs"
								color={color.primary}
							/>
						) : (
							<>
								<Text accessibilityLiveRegion="polite" style={styles.secondary}>
									{snapshot.status === "error"
										? "Não deu pra carregar a Biblioteca."
										: hasFiles
											? "Nenhum PDF encontrado para esta busca."
											: "Nenhum PDF nesta campanha."}
								</Text>
								{snapshot.status === "error" ||
								hasFiles ||
								snapshot.canManage ? (
									<Pressable
										accessibilityRole="button"
										onPress={
											snapshot.status === "error"
												? onRetry
												: hasFiles
													? () => setSearch("")
													: onManage
										}
										style={({ pressed }) => [
											styles.action,
											pressed && styles.pressed,
										]}
									>
										<Text style={styles.actionLabel}>
											{snapshot.status === "error"
												? "Tentar de novo"
												: hasFiles
													? "Limpar busca"
													: "Gerenciar PDFs"}
										</Text>
									</Pressable>
								) : null}
							</>
						)}
					</View>
				}
				renderItem={({ item }) => (
					<Pressable
						accessibilityRole="button"
						onPress={() => onOpen(item.id)}
						style={({ pressed }) => [styles.card, pressed && styles.pressed]}
					>
						<View style={styles.fileIcon}>
							<Ionicons
								name="document-text-outline"
								size={22}
								color={color.primary}
							/>
						</View>
						<View style={styles.copy}>
							<Text style={styles.fileTitle}>{item.title}</Text>
							<Text style={styles.secondary}>
								{[item.size, item.date].filter(Boolean).join(" · ")}
							</Text>
						</View>
						<Ionicons
							name="chevron-forward"
							size={18}
							color={color.mutedForeground}
						/>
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
	secondary: { color: color.mutedForeground, fontSize: 14 },
	iconButton: {
		width: 48,
		minHeight: 48,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: 14,
		backgroundColor: color.card,
	},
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
	count: {
		color: color.mutedForeground,
		fontSize: 13,
		fontVariant: ["tabular-nums"],
	},
	card: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		minHeight: 76,
		padding: 12,
		borderRadius: 16,
		borderWidth: 1,
		borderColor: color.border,
		backgroundColor: color.card,
	},
	fileIcon: {
		width: 42,
		height: 42,
		borderRadius: 12,
		justifyContent: "center",
		alignItems: "center",
		backgroundColor: color.primaryMuted,
	},
	fileTitle: { color: color.foreground, fontSize: 16, fontWeight: "700" },
	empty: { alignItems: "center", padding: 24, gap: 12 },
	action: {
		minHeight: 44,
		paddingHorizontal: 14,
		justifyContent: "center",
		borderRadius: 12,
		backgroundColor: color.primaryMuted,
	},
	actionLabel: { color: color.primary, fontSize: 14, fontWeight: "700" },
	pressed: { opacity: 0.78, transform: [{ scale: 0.98 }] },
});
