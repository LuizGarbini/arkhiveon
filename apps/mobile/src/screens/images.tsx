import Ionicons from "@expo/vector-icons/Ionicons";
import type { RouteProp } from "@react-navigation/native";
import { Image } from "expo-image";
import { useDeferredValue, useState } from "react";
import {
	Alert,
	FlatList,
	StyleSheet,
	Text,
	useWindowDimensions,
	View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
	useAnimatedStyle,
	useSharedValue,
	withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import {
	countGalleryFilters,
	type GalleryFilter,
	selectGalleryAssets,
} from "@/lib/image-gallery";
import { imageVisibilityLabel } from "@/lib/image-visibility";
import { useCampaign } from "../campaign";
import { fold } from "../entities";
import { Choices, TextField } from "../fields";
import { addToGallery, pickImage, useEditImage, useGallery } from "../images";
import { type StackParams, useNav } from "../navigation";
import { useUserId } from "../session";
import { color, gutter, radius, text } from "../theme";
import {
	Button,
	Empty,
	Failure,
	IconButton,
	ScreenHeader,
	SearchField,
	Segments,
	SheetFrame,
	Skeleton,
	spring,
	Touchable,
	useToast,
} from "../ui";

const gap = 6;

export function ImagesScreen() {
	const nav = useNav();
	const toast = useToast();
	const userId = useUserId();
	const { width } = useWindowDimensions();
	const { active } = useCampaign();
	const gallery = useGallery();
	const { refresh } = useEditImage();
	const [filter, setFilter] = useState<GalleryFilter>("all");
	const [search, setSearch] = useState("");
	const [sending, setSending] = useState(false);
	const term = useDeferredValue(fold(search.trim()));
	const counts = countGalleryFilters(gallery.items);
	const shown = selectGalleryAssets(
		gallery.items.filter((image) => fold(image.name).includes(term)),
		filter,
		"recent",
	);
	const columns = Math.max(3, Math.floor(width / 150));
	const size = (width - gutter * 2 - gap * (columns - 1)) / columns;
	const filters = (
		[
			["all", "Todas"],
			["private", "Privadas"],
			["vtt-maps", "Mapas"],
		] as const
	).filter(([value]) => value === "all" || counts[value] > 0);

	async function add() {
		if (!active) return;
		try {
			const image = await pickImage();
			if (!image) return;
			setSending(true);
			await addToGallery(image, active, userId);
			await refresh();
		} catch (error) {
			toast.fail(error);
		} finally {
			setSending(false);
		}
	}

	return (
		<View style={styles.screen}>
			<ScreenHeader onBack={() => nav.goBack()} title="Imagens">
				<IconButton
					disabled={sending}
					icon={sending ? "cloud-upload-outline" : "add"}
					label="Enviar imagem"
					onPress={() => void add()}
					tint={color.primary}
				/>
			</ScreenHeader>
			<View style={styles.tools}>
				{gallery.items.length >= 12 ? (
					<SearchField
						onChange={setSearch}
						placeholder="Buscar imagem"
						value={search}
					/>
				) : null}
				{filters.length > 1 ? (
					<Segments
						onChange={setFilter}
						options={filters.map(([value, label]) => ({
							value,
							label: `${label} · ${counts[value]}`,
						}))}
						value={filter}
					/>
				) : null}
			</View>
			{gallery.isPending ? (
				<View style={styles.waiting}>
					{["a", "b", "c", "d", "e", "f"].map((key) => (
						<Skeleton key={key} style={{ width: size, height: size }} />
					))}
				</View>
			) : gallery.isError && gallery.items.length === 0 ? (
				<Failure error={gallery.error} onRetry={() => void gallery.refetch()} />
			) : (
				<FlatList
					key={columns}
					columnWrapperStyle={styles.columns}
					contentContainerStyle={styles.grid}
					data={
						sending ? [null, ...shown] : (shown as (typeof shown)[number][])
					}
					keyboardShouldPersistTaps="handled"
					keyExtractor={(image) => image?.id ?? "enviando"}
					ListEmptyComponent={
						<Empty
							icon="images-outline"
							mascot={!term}
							title={term ? "Nada encontrado" : "Nenhuma imagem ainda"}
							message={
								term
									? "Tente outra palavra do nome."
									: "Retratos, mapas e cenas da campanha ficam aqui."
							}
							action={term ? undefined : "Enviar imagem"}
							onAction={() => void add()}
						/>
					}
					numColumns={columns}
					onRefresh={() => void gallery.refetch()}
					refreshing={gallery.isRefetching}
					renderItem={({ item: image }) =>
						image ? (
							<Touchable
								accessibilityLabel={image.name}
								onPress={() =>
									nav.navigate("Photo", {
										url: image.url,
										title: image.name,
										imageId: image.id,
									})
								}
							>
								<Image
									contentFit="cover"
									recyclingKey={image.id}
									source={{ uri: image.url }}
									style={[styles.thumb, { width: size, height: size }]}
									transition={150}
								/>
								{image.isPrivate ? (
									<View style={styles.lock}>
										<Ionicons
											name="eye-off"
											size={13}
											color={color.foreground}
										/>
									</View>
								) : null}
							</Touchable>
						) : (
							<Skeleton style={{ width: size, height: size }} />
						)
					}
				/>
			)}
		</View>
	);
}

/** Imagem em tela cheia: pinça amplia, dois toques alternam, arrastar fecha. */
export function PhotoScreen({
	route,
}: {
	route: RouteProp<StackParams, "Photo">;
}) {
	const { imageId } = route.params;
	const nav = useNav();
	const insets = useSafeAreaInsets();
	const { width, height } = useWindowDimensions();
	const { items } = useGallery();
	const asset = items.find((item) => item.id === imageId);
	const title = asset?.name ?? route.params.title;
	const scale = useSharedValue(1);
	const from = useSharedValue(1);
	const x = useSharedValue(0);
	const y = useSharedValue(0);
	const startX = useSharedValue(0);
	const startY = useSharedValue(0);
	const close = () => nav.goBack();

	const reset = () => {
		"worklet";
		scale.value = withSpring(1, spring);
		x.value = withSpring(0, spring);
		y.value = withSpring(0, spring);
	};
	const limit = (value: number, side: number) => {
		"worklet";
		const edge = Math.max(0, (side * scale.value - side) / 2);
		return Math.min(edge, Math.max(-edge, value));
	};
	const pinch = Gesture.Pinch()
		.onStart(() => {
			from.value = scale.value;
		})
		.onUpdate((event) => {
			scale.value = Math.min(6, Math.max(0.8, from.value * event.scale));
		})
		.onEnd(() => {
			if (scale.value <= 1.05) reset();
		});
	const pan = Gesture.Pan()
		.minDistance(8)
		.onStart(() => {
			startX.value = x.value;
			startY.value = y.value;
		})
		.onUpdate((event) => {
			if (scale.value > 1.05) {
				x.value = limit(startX.value + event.translationX, width);
				y.value = limit(startY.value + event.translationY, height);
			} else y.value = event.translationY;
		})
		.onEnd((event) => {
			if (scale.value > 1.05) return;
			if (Math.abs(event.translationY) > 110 || Math.abs(event.velocityY) > 900)
				scheduleOnRN(close);
			else reset();
		});
	const twice = Gesture.Tap()
		.numberOfTaps(2)
		.onEnd(() => {
			if (scale.value > 1.05) reset();
			else scale.value = withSpring(2.5, spring);
		});
	const photo = useAnimatedStyle(() => ({
		transform: [
			{ translateX: x.value },
			{ translateY: y.value },
			{ scale: scale.value },
		],
	}));
	const backdrop = useAnimatedStyle(() => ({
		opacity:
			scale.value > 1.05
				? 1
				: 1 - Math.min(0.7, Math.abs(y.value) / (height * 0.6)),
	}));

	return (
		<View style={styles.flex}>
			<Animated.View style={[styles.backdrop, backdrop]} />
			<GestureDetector gesture={Gesture.Simultaneous(pinch, pan, twice)}>
				<Animated.View style={[styles.flex, photo]}>
					<Image
						accessibilityLabel={title}
						contentFit="contain"
						source={{ uri: route.params.url }}
						style={styles.flex}
						transition={150}
					/>
				</Animated.View>
			</GestureDetector>
			<View
				pointerEvents="box-none"
				style={[styles.photoTop, { paddingTop: insets.top + 4 }]}
			>
				<IconButton filled icon="close" label="Fechar" onPress={close} />
				<View style={styles.photoTitle}>
					<Text numberOfLines={1} style={text.strong}>
						{title}
					</Text>
					{asset ? (
						<Text numberOfLines={1} style={text.small}>
							{imageVisibilityLabel(asset.isPrivate, asset.audience)}
						</Text>
					) : null}
				</View>
				{asset ? (
					<IconButton
						filled
						icon="ellipsis-horizontal"
						label="Editar imagem"
						onPress={() => nav.navigate("ImageEdit", { id: asset.id })}
					/>
				) : null}
			</View>
		</View>
	);
}

export function ImageEditScreen({
	route,
}: {
	route: RouteProp<StackParams, "ImageEdit">;
}) {
	const nav = useNav();
	const toast = useToast();
	const { items } = useGallery();
	const { save, remove } = useEditImage();
	const image = items.find((item) => item.id === route.params.id);
	const [draft, setName] = useState<string | null>(null);
	const name = draft ?? image?.name ?? "";
	// Só grava a visibilidade se a pessoa mexer nela: há combinações que só o site cria.
	const [chosen, setAudience] = useState<string | null>(null);
	const audience =
		chosen ??
		(!image?.isPrivate
			? "table"
			: image.audience?.players
				? "players"
				: image.audience?.coGms
					? "staff"
					: "owner");
	if (!image) return null;

	const done = (work: Promise<void>, pages: number) =>
		void work.then(() => nav.pop(pages), toast.fail);

	return (
		<SheetFrame title="Imagem">
			<TextField label="Nome" onChange={setName} value={name} />
			<Choices
				label="Quem vê"
				onChange={setAudience}
				options={[
					{ value: "table", label: "Toda a mesa" },
					{ value: "staff", label: "Co-mestres" },
					{ value: "players", label: "Jogadores" },
					{ value: "owner", label: "Só o mestre" },
				]}
				value={audience}
			/>
			<View style={styles.actions}>
				<Button
					label="Excluir"
					onPress={() =>
						Alert.alert(
							`Excluir ${image.name}?`,
							"Onde ela aparecer, o espaço fica vazio. Não dá para recuperar.",
							[
								{ text: "Cancelar", style: "cancel" },
								{
									text: "Excluir",
									style: "destructive",
									onPress: () => done(remove(image), 2),
								},
							],
						)
					}
					style={styles.flex}
					variant="danger"
				/>
				<Button
					disabled={name.trim() === ""}
					label="Salvar"
					onPress={() =>
						done(
							save(image.id, {
								name: name.trim(),
								...(chosen
									? {
											is_private: chosen !== "table",
											visible_to_co_gms: chosen === "staff",
											visible_to_players: chosen === "players",
										}
									: {}),
							}),
							1,
						)
					}
					style={styles.flex}
				/>
			</View>
		</SheetFrame>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	screen: { flex: 1, backgroundColor: color.background },
	tools: { gap: 8, paddingHorizontal: gutter, paddingBottom: 10 },
	waiting: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap,
		paddingHorizontal: gutter,
	},
	grid: { flexGrow: 1, gap, paddingHorizontal: gutter, paddingBottom: 32 },
	columns: { gap },
	thumb: { borderRadius: radius.sm, backgroundColor: color.elevated },
	lock: {
		position: "absolute",
		right: 6,
		top: 6,
		padding: 4,
		borderRadius: radius.pill,
		backgroundColor: "hsla(253, 30%, 5%, 0.7)",
	},
	backdrop: {
		...StyleSheet.absoluteFill,
		backgroundColor: color.background,
	},
	photoTop: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingHorizontal: gutter,
	},
	photoTitle: { flex: 1, minWidth: 0 },
	actions: { flexDirection: "row", gap: 10 },
});
