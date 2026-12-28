import type { RouteProp } from "@react-navigation/native";
import { Image } from "expo-image";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCampaign } from "../campaign";
import { useCanDelete, useCanEdit, useEntity, useSaveEntity } from "../data";
import { entityTitle, kinds, read } from "../entities";
import { type StackParams, useNav } from "../navigation";
import { color, gutter, radius, text } from "../theme";
import {
	Empty,
	Failure,
	IconButton,
	Loading,
	Pill,
	ScreenHeader,
	Touchable,
	useToast,
} from "../ui";
import { LongText } from "./sheet";

export function DetailScreen({
	route,
}: {
	route: RouteProp<StackParams, "Detail">;
}) {
	const { kind, id } = route.params;
	const spec = kinds[kind];
	const nav = useNav();
	const toast = useToast();
	const insets = useSafeAreaInsets();
	const { isStaff, isWorldStaff } = useCampaign();
	const query = useEntity(kind, id);
	const { remove } = useSaveEntity();
	const entity = query.entity;
	const canEdit = useCanEdit(kind, entity);
	const canDelete = useCanDelete(kind, entity);
	const staff = kind === "session" ? isStaff : isWorldStaff;

	if (!entity)
		return (
			<View style={styles.screen}>
				<ScreenHeader onBack={() => nav.goBack()} title={spec.singular} />
				{query.isPending ? (
					<Loading />
				) : query.isError ? (
					<Failure error={query.error} onRetry={() => void query.refetch()} />
				) : (
					<Empty
						icon={spec.icon}
						title="Não está mais aqui"
						message="Este registro foi removido ou deixou de ser compartilhado."
					/>
				)}
			</View>
		);

	const raw = entity as unknown as Record<string, unknown>;
	const fields = spec.steps
		.flatMap((step) => step.fields)
		.filter(
			(field) => field.key !== spec.titleKey && (staff || !field.staffOnly),
		);
	const pills = fields.flatMap((field) => {
		if (field.type === "switch")
			return raw[field.key] === true ? [field.label] : [];
		if (field.type !== "select") return [];
		const option = field.options?.find((o) => o.value === raw[field.key]);
		return option ? [option.label] : [];
	});
	const facts = fields.filter(
		(field) =>
			(!field.type || field.type === "short" || field.type === "number") &&
			read(entity, field.key),
	);
	const texts = fields.filter((field) => field.type === "long");
	const image = read(entity, "imageUrl");
	const secret = read(entity, "visibility") === "master_secret";
	const bare =
		facts.length === 0 && texts.every((field) => !read(entity, field.key));

	const confirmRemove = () =>
		Alert.alert(
			`Excluir ${entityTitle(kind, entity)}?`,
			"Some para toda a mesa e não pode ser recuperado.",
			[
				{ text: "Cancelar", style: "cancel" },
				{
					text: "Excluir",
					style: "destructive",
					onPress: () =>
						void remove(kind, entity).then(() => nav.goBack(), toast.fail),
				},
			],
		);

	return (
		<View style={styles.screen}>
			<ScreenHeader onBack={() => nav.goBack()} title={spec.singular}>
				{canDelete ? (
					<IconButton
						icon="trash-outline"
						label="Excluir"
						onPress={confirmRemove}
						tint={color.mutedForeground}
					/>
				) : null}
				{canEdit ? (
					<IconButton
						icon="create-outline"
						label="Editar"
						onPress={() => nav.navigate("Form", { kind, id })}
						tint={color.primary}
					/>
				) : null}
			</ScreenHeader>
			<ScrollView
				contentContainerStyle={[
					styles.content,
					{ paddingBottom: insets.bottom + 24 },
				]}
			>
				{/^https?:\/\//.test(image) ? (
					<Touchable
						accessibilityLabel={`Ampliar a imagem de ${entityTitle(kind, entity)}`}
						onPress={() =>
							nav.navigate("Photo", {
								url: image,
								title: entityTitle(kind, entity),
							})
						}
					>
						<Image
							contentFit="cover"
							contentPosition="top"
							source={{ uri: image }}
							style={styles.image}
							transition={150}
						/>
					</Touchable>
				) : null}
				<Text accessibilityRole="header" style={text.title}>
					{entityTitle(kind, entity)}
				</Text>
				{pills.length > 0 || secret ? (
					<View style={styles.pills}>
						{secret ? (
							<Pill
								icon="eye-off-outline"
								label="Só mestres"
								tint={color.warning}
							/>
						) : null}
						{pills.map((label) => (
							<Pill key={label} label={label} tint={spec.tint} />
						))}
					</View>
				) : null}
				{facts.length > 0 ? (
					<View style={styles.facts}>
						{facts.map((field) => (
							<View
								key={field.key}
								style={[styles.fact, field.type ? null : styles.factWide]}
							>
								<Text style={text.label}>{field.label}</Text>
								<Text style={text.strong}>{read(entity, field.key)}</Text>
							</View>
						))}
					</View>
				) : null}
				{texts.map((field) => (
					<LongText
						key={field.key}
						title={field.label}
						value={read(entity, field.key)}
					/>
				))}
				{bare ? (
					<Text style={text.small}>
						{canEdit
							? "Só o nome por enquanto. Toque no lápis para completar."
							: "O mestre ainda não escreveu mais nada aqui."}
					</Text>
				) : null}
			</ScrollView>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: color.background },
	content: { gap: 14, paddingHorizontal: gutter },
	image: {
		width: "100%",
		height: 210,
		borderRadius: radius.lg,
		backgroundColor: color.elevated,
	},
	pills: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	facts: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap: 14,
		padding: 14,
		borderRadius: radius.lg,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: color.border,
		backgroundColor: color.card,
	},
	fact: { flexBasis: "45%", flexGrow: 1, gap: 2 },
	factWide: { flexBasis: "100%" },
});
