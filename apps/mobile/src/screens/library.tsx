import type { RouteProp } from "@react-navigation/native";
import { getDocumentAsync } from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useDeferredValue, useEffect, useState } from "react";
import {
	Alert,
	FlatList,
	Linking,
	StyleSheet,
	Text,
	TurboModuleRegistry,
	useWindowDimensions,
	View,
} from "react-native";
import type { PdfView as NativePdfView } from "react-native-better-pdf";
import { useCampaign } from "../campaign";
import { libraryFileUrl, useEditLibrary, useLibrary } from "../data";
import { fold } from "../entities";
import { TextField } from "../fields";
import { Icon } from "../icon";
import { type StackParams, useNav } from "../navigation";
import { color, font, gutter, radius, text } from "../theme";
import {
	Button,
	Empty,
	Failure,
	IconButton,
	Loading,
	ScreenHeader,
	SearchField,
	SheetFrame,
	Touchable,
	tap,
	usePull,
	useToast,
} from "../ui";
import { bannerTint, fade } from "../world-art";

// O leitor depende de código nativo que não existe no Expo Go.
const PdfView = TurboModuleRegistry.get("NitroModules")
	? (require("react-native-better-pdf").PdfView as typeof NativePdfView)
	: null;

export function LibraryScreen() {
	const nav = useNav();
	const { width } = useWindowDimensions();
	const query = useLibrary();
	const pull = usePull(query.refetch);
	const toast = useToast();
	const { isStaff } = useCampaign();
	const { add } = useEditLibrary();
	const [sent, setSent] = useState<number | null>(null);
	const [search, setSearch] = useState("");
	const term = useDeferredValue(fold(search.trim()));
	const files = query.data ?? [];
	const columns = Math.max(2, Math.floor((width - gutter) / 150));

	function manage({ id, title }: { id: string; title: string }) {
		tap();
		nav.navigate("LibraryFile", { id, title });
	}

	async function upload() {
		try {
			const picked = await getDocumentAsync({
				type: "application/pdf",
				copyToCacheDirectory: true,
			});
			const file = picked.assets?.[0];
			if (picked.canceled || !file) return;
			setSent(0);
			await add(file.uri, file.name, setSent);
			toast.show("PDF na Biblioteca.");
		} catch (error) {
			toast.fail(error);
		} finally {
			setSent(null);
		}
	}

	return (
		<View style={styles.screen}>
			<ScreenHeader
				onBack={() => nav.goBack()}
				subtitle={sent === null ? undefined : `Enviando PDF · ${sent}%`}
				title="Biblioteca"
			>
				{isStaff ? (
					<IconButton
						disabled={sent !== null}
						icon={sent === null ? "add" : "cloud-upload-outline"}
						label="Enviar PDF"
						onPress={() => void upload()}
						tint={color.primary}
					/>
				) : null}
			</ScreenHeader>
			{files.length >= 8 ? (
				<View style={styles.search}>
					<SearchField
						onChange={setSearch}
						placeholder="Buscar PDF"
						value={search}
					/>
				</View>
			) : null}
			{query.isPending ? (
				<Loading />
			) : query.isError && files.length === 0 ? (
				<Failure error={query.error} onRetry={() => void query.refetch()} />
			) : (
				<FlatList
					key={columns}
					columnWrapperStyle={styles.columns}
					contentContainerStyle={styles.list}
					data={files.filter((file) => fold(file.title).includes(term))}
					keyboardShouldPersistTaps="handled"
					keyExtractor={(file) => file.id}
					ListEmptyComponent={
						<Empty
							icon="RpgLibrary"
							mascot={!term}
							title={term ? "Nada encontrado" : "Nenhum PDF ainda"}
							message={
								term
									? "Tente outra palavra do título."
									: isStaff
										? "Envie os livros da campanha e a mesa toda lê daqui."
										: "Os livros que o mestre enviar aparecem aqui."
							}
							action={term || !isStaff ? undefined : "Enviar PDF"}
							onAction={() => void upload()}
						/>
					}
					numColumns={columns}
					{...pull}
					renderItem={({ item }) => (
						<View
							style={{
								width: (width - gutter * 2 - 12 * (columns - 1)) / columns,
							}}
						>
							<Touchable
								accessibilityLabel={`Ler ${item.title}`}
								onLongPress={isStaff ? () => manage(item) : undefined}
								onPress={() =>
									nav.navigate("Reader", { fileId: item.id, title: item.title })
								}
								style={styles.book}
							>
								{item.cover ? (
									<Image
										contentFit="cover"
										contentPosition="top"
										source={{ uri: item.cover }}
										style={styles.cover}
										transition={150}
									/>
								) : (
									<Bound title={item.title} />
								)}
								{item.cover ? (
									<Text numberOfLines={2} style={styles.bookTitle}>
										{item.title}
									</Text>
								) : null}
							</Touchable>
							{isStaff ? (
								<View style={styles.manage}>
									<IconButton
										filled
										icon="ellipsis-horizontal"
										label={`Renomear ou excluir ${item.title}`}
										onPress={() => manage(item)}
									/>
								</View>
							) : null}
						</View>
					)}
				/>
			)}
		</View>
	);
}

/** PDF sem capa: um livro encadernado, com o título gravado. */
function Bound({ title }: { title: string }) {
	const tint = bannerTint(title);
	return (
		<View
			accessible={false}
			style={[styles.cover, styles.bound, { borderColor: fade(tint, 0.6) }]}
		>
			<LinearGradient
				colors={[fade(tint, 0.55), fade(tint, 0.16)]}
				end={{ x: 1, y: 1 }}
				start={{ x: 0, y: 0 }}
				style={StyleSheet.absoluteFill}
			/>
			<View style={styles.boundSpine} />
			<View style={[styles.boundFrame, { borderColor: fade(tint, 0.8) }]}>
				<Icon name="RpgTome" size={26} color={tint} />
				<Text
					allowFontScaling={false}
					numberOfLines={4}
					style={styles.boundTitle}
				>
					{title}
				</Text>
			</View>
		</View>
	);
}

export function LibraryFileScreen({
	route,
}: {
	route: RouteProp<StackParams, "LibraryFile">;
}) {
	const { id } = route.params;
	const nav = useNav();
	const toast = useToast();
	const { rename, remove } = useEditLibrary();
	const [title, setTitle] = useState(route.params.title);
	const [busy, setBusy] = useState(false);
	const run = (work: Promise<void>) => {
		setBusy(true);
		void work.then(
			() => nav.goBack(),
			(error) => {
				toast.fail(error);
				setBusy(false);
			},
		);
	};
	return (
		<SheetFrame title="PDF da Biblioteca">
			<TextField label="Nome" onChange={setTitle} value={title} />
			<View style={styles.actions}>
				<Button
					disabled={busy}
					label="Excluir"
					onPress={() =>
						Alert.alert(
							`Excluir ${route.params.title}?`,
							"O PDF some para toda a mesa e não pode ser recuperado.",
							[
								{ text: "Cancelar", style: "cancel" },
								{
									text: "Excluir",
									style: "destructive",
									onPress: () => run(remove(id)),
								},
							],
						)
					}
					style={styles.flex}
					variant="danger"
				/>
				<Button
					busy={busy}
					disabled={title.trim() === "" || title === route.params.title}
					label="Salvar"
					onPress={() => run(rename(id, title))}
					style={styles.flex}
				/>
			</View>
		</SheetFrame>
	);
}

/** Baixa uma cópia temporária, apagada ao sair da leitura. */
export function ReaderScreen({
	route,
}: {
	route: RouteProp<StackParams, "Reader">;
}) {
	const { fileId, title } = route.params;
	const nav = useNav();
	const { width } = useWindowDimensions();
	const [attempt, setAttempt] = useState(0);
	const [uri, setUri] = useState<string | null>(null);
	const [error, setError] = useState<unknown>(null);
	const [progress, setProgress] = useState<number | null>(null);
	const [page, setPage] = useState({ current: 0, total: 0 });

	// biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` refaz o download.
	useEffect(() => {
		const controller = new AbortController();
		const folder = new Directory(
			Paths.cache,
			`library-${fileId}-${Date.now()}`,
		);
		const clean = () => {
			try {
				if (folder.exists) folder.delete();
			} catch {
				// O sistema pode já ter limpado o cache.
			}
		};
		async function open() {
			try {
				const url = await libraryFileUrl(fileId);
				if (controller.signal.aborted) return;
				folder.create();
				const file = await File.downloadFileAsync(
					url,
					new File(folder, "document.pdf"),
					{
						signal: controller.signal,
						onProgress: ({ bytesWritten, totalBytes }) => {
							if (totalBytes > 0)
								setProgress(Math.floor((bytesWritten / totalBytes) * 100));
						},
					},
				);
				if (!controller.signal.aborted) setUri(file.uri);
			} catch (reason) {
				if (!controller.signal.aborted) setError(reason);
			} finally {
				if (controller.signal.aborted) clean();
			}
		}
		void open();
		return () => {
			controller.abort();
			clean();
		};
	}, [fileId, attempt]);

	return (
		<View style={styles.screen}>
			<ScreenHeader
				onBack={() => nav.goBack()}
				subtitle={
					page.total > 0 ? `Página ${page.current} de ${page.total}` : undefined
				}
				title={title}
			/>
			{!PdfView ? (
				<Empty
					icon="document-outline"
					title="Leitor indisponível"
					message="Instale a versão completa do app para ler PDFs."
				/>
			) : error ? (
				<Failure
					error={error}
					onRetry={() => {
						setError(null);
						setUri(null);
						setProgress(null);
						setAttempt(attempt + 1);
					}}
				/>
			) : (
				<View style={styles.flex}>
					{uri ? (
						<PdfView
							onError={() => setError(new Error("O PDF não pôde ser aberto."))}
							onLinkPress={({ url }) => {
								if (/^https?:\/\//.test(url)) void Linking.openURL(url);
							}}
							onLoad={({ pageCount }) =>
								setPage({ current: 1, total: pageCount })
							}
							onPageChange={({ page, pageCount }) =>
								setPage({ current: page + 1, total: pageCount })
							}
							source={{ uri }}
							spreadMode={width >= 900 ? "book" : "none"}
							style={styles.flex}
						/>
					) : null}
					{page.total === 0 ? (
						<View style={[StyleSheet.absoluteFill, styles.wait]}>
							<Loading label="Abrindo PDF" />
							{progress === null ? null : (
								<Text style={text.small}>Baixando · {progress}%</Text>
							)}
						</View>
					) : null}
				</View>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1 },
	screen: { flex: 1, backgroundColor: color.background },
	search: { paddingHorizontal: gutter, paddingBottom: 12 },
	list: { flexGrow: 1, gap: 18, paddingHorizontal: gutter, paddingBottom: 32 },
	actions: { flexDirection: "row", gap: 10 },
	columns: { gap: 12 },
	book: { gap: 8 },
	manage: { position: "absolute", top: 6, right: 6 },
	cover: {
		width: "100%",
		aspectRatio: 0.72,
		borderRadius: radius.md,
		backgroundColor: color.elevated,
	},
	bound: { overflow: "hidden", borderWidth: 1, flexDirection: "row" },
	boundSpine: { width: 12, backgroundColor: "hsla(253, 30%, 3%, 0.45)" },
	boundFrame: {
		flex: 1,
		margin: 10,
		padding: 8,
		gap: 10,
		alignItems: "center",
		justifyContent: "center",
		borderWidth: 1,
		borderRadius: radius.sm,
	},
	boundTitle: {
		color: color.foreground,
		fontFamily: font.display,
		fontSize: 14,
		lineHeight: 19,
		textAlign: "center",
	},
	bookTitle: {
		color: color.foreground,
		fontFamily: font.medium,
		fontSize: 13,
		lineHeight: 18,
	},
	wait: { alignItems: "center", paddingBottom: 80 },
});
