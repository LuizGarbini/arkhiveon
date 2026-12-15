import Ionicons from "@expo/vector-icons/Ionicons";
import { Directory, File, Paths } from "expo-file-system";
import { useEffect, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	Linking,
	Pressable,
	StyleSheet,
	Text,
	TurboModuleRegistry,
	useWindowDimensions,
	View,
} from "react-native";
import type { PdfView as NativePdfView } from "react-native-better-pdf";
import type { LibraryReaderRequest } from "./library-bridge";
import { color } from "./theme";

const PdfView = TurboModuleRegistry.get("NitroModules")
	? (require("react-native-better-pdf").PdfView as typeof NativePdfView)
	: null;

export const hasNativeLibraryReader = PdfView !== null;

function openDocumentLink(target: string) {
	try {
		const url = new URL(target);
		if (url.protocol !== "https:" && url.protocol !== "http:") return;
		void Linking.openURL(url.href).catch(() =>
			Alert.alert("Não foi possível abrir o link"),
		);
	} catch {
		// Ignore malformed PDF annotations.
	}
}

export function LibraryReaderScreen({
	request,
	onBack,
	onWebOptions,
}: {
	request: LibraryReaderRequest;
	onBack: () => void;
	onWebOptions: () => void;
}) {
	const [localUri, setLocalUri] = useState<string | null>(null);
	const [error, setError] = useState(false);
	const [page, setPage] = useState(1);
	const [pageCount, setPageCount] = useState(0);
	const { width } = useWindowDimensions();

	useEffect(() => {
		const controller = new AbortController();
		const dir = new Directory(
			Paths.cache,
			`library-${request.fileId}-${Date.now()}`,
		);
		function removeCopy() {
			try {
				if (dir.exists) dir.delete();
			} catch {
				// The temporary copy may already have been evicted from the cache.
			}
		}
		async function open() {
			try {
				dir.create();
				const file = await File.downloadFileAsync(
					request.url,
					new File(dir, "document.pdf"),
					{
						signal: controller.signal,
					},
				);
				if (!controller.signal.aborted) setLocalUri(file.uri);
			} catch {
				if (!controller.signal.aborted) setError(true);
			} finally {
				if (controller.signal.aborted) removeCopy();
			}
		}
		void open();
		return () => {
			controller.abort();
			removeCopy();
		};
	}, [request.fileId, request.url]);

	return (
		<View style={styles.screen} accessibilityViewIsModal>
			<View style={styles.header}>
				<Pressable
					accessibilityRole="button"
					accessibilityLabel="Voltar à biblioteca"
					onPress={onBack}
					style={({ pressed }) => [styles.button, pressed && styles.pressed]}
				>
					<Ionicons name="chevron-back" size={23} color={color.primary} />
				</Pressable>
				<View style={styles.heading}>
					<Text
						accessibilityRole="header"
						numberOfLines={2}
						style={styles.title}
					>
						{request.title}
					</Text>
					{pageCount > 0 ? (
						<Text style={styles.page}>
							Página {page} de {pageCount}
						</Text>
					) : null}
				</View>
				<Pressable
					accessibilityRole="button"
					accessibilityLabel="Opções do PDF"
					onPress={onWebOptions}
					style={({ pressed }) => [styles.button, pressed && styles.pressed]}
				>
					<Ionicons
						name="ellipsis-horizontal"
						size={22}
						color={color.primary}
					/>
				</Pressable>
			</View>
			{error ? (
				<View style={styles.message}>
					<Text style={styles.title}>Não foi possível abrir este PDF.</Text>
					<Pressable
						accessibilityRole="button"
						onPress={onWebOptions}
						style={styles.button}
					>
						<Text style={styles.link}>Abrir no visualizador web</Text>
					</Pressable>
				</View>
			) : (
				<View style={styles.content}>
					{localUri && PdfView ? (
						<PdfView
							source={{ uri: localUri }}
							style={styles.content}
							spreadMode={width >= 900 ? "book" : "none"}
							onLoad={({ pageCount }) => setPageCount(pageCount)}
							onPageChange={({ page, pageCount }) => {
								setPage(page + 1);
								setPageCount(pageCount);
							}}
							onError={() => setError(true)}
							onLinkPress={({ url }) => openDocumentLink(url)}
						/>
					) : null}
					{pageCount === 0 ? (
						<View style={[StyleSheet.absoluteFill, styles.message]}>
							<ActivityIndicator
								color={color.primary}
								accessibilityLabel="Abrindo PDF"
							/>
						</View>
					) : null}
				</View>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { ...StyleSheet.absoluteFill, backgroundColor: color.background },
	content: { flex: 1 },
	header: {
		alignItems: "center",
		backgroundColor: color.card,
		borderBottomColor: color.border,
		borderBottomWidth: StyleSheet.hairlineWidth,
		flexDirection: "row",
		gap: 8,
		minHeight: 56,
		paddingHorizontal: 8,
		paddingVertical: 5,
	},
	heading: { flex: 1 },
	title: { color: color.foreground, fontSize: 16, fontWeight: "600" },
	page: {
		color: color.mutedForeground,
		fontSize: 12,
		fontVariant: ["tabular-nums"],
	},
	button: {
		alignItems: "center",
		justifyContent: "center",
		minHeight: 44,
		minWidth: 44,
	},
	pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
	message: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		gap: 8,
		padding: 16,
	},
	link: { color: color.primary, fontSize: 15, fontWeight: "600" },
});
