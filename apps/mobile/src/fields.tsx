import { Image, type ImageSource } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { createContext, type ReactNode, use, useRef, useState } from "react";
import {
	Alert,
	Keyboard,
	KeyboardAvoidingView,
	Platform,
	ScrollView,
	StyleSheet,
	Switch,
	Text,
	TextInput,
	type TextInputProps,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCampaign } from "./campaign";
import type { FieldSpec, IconName } from "./entities";
import { addToGallery, pickImage } from "./images";
import { useUserId } from "./session";
import { color, font, gutter, radius, text, touch } from "./theme";
import {
	Avatar,
	Button,
	IconButton,
	Segments,
	Touchable,
	tap,
	useToast,
} from "./ui";
import { fade } from "./world-art";

export type Values = Record<string, unknown>;

/** Sobe o formulário até o campo inteiro caber acima do teclado. */
const RevealField = createContext<((field: View | null) => void) | null>(null);

/** Antes de o teclado terminar de subir não há o que medir. */
function whenKeyboardIsUp(run: () => void) {
	if (Keyboard.isVisible()) return void requestAnimationFrame(run);
	const shown = Keyboard.addListener("keyboardDidShow", () => {
		shown.remove();
		run();
	});
}

export function TextField({
	label,
	value,
	onChange,
	long = false,
	half = false,
	maxHeight,
	...props
}: Omit<TextInputProps, "value" | "onChangeText" | "onChange" | "style"> & {
	label: string;
	value: string;
	onChange: (value: string) => void;
	long?: boolean;
	/** Divide a linha com outro campo curto. */
	half?: boolean;
	/** Texto longo colado rola dentro do campo em vez de empurrar o botão. */
	maxHeight?: number;
}) {
	const reveal = use(RevealField);
	const field = useRef<View>(null);
	const focused = useRef(false);
	return (
		<View
			ref={field}
			collapsable={false}
			style={[styles.field, half && styles.half]}
		>
			<Text maxFontSizeMultiplier={1.25} numberOfLines={1} style={text.label}>
				{label}
			</Text>
			<TextInput
				accessibilityLabel={label}
				// Nome de fantasia não está no dicionário: o corretor só atrapalha.
				autoCorrect={long}
				multiline={long}
				onChangeText={onChange}
				placeholderTextColor={color.mutedForeground}
				selectionColor={color.primary}
				textAlignVertical={long ? "top" : "center"}
				{...props}
				onBlur={(event) => {
					focused.current = false;
					props.onBlur?.(event);
				}}
				onContentSizeChange={(event) => {
					// O texto ganhou uma linha: o campo cresce para trás do teclado.
					if (long && focused.current)
						requestAnimationFrame(() => reveal?.(field.current));
					props.onContentSizeChange?.(event);
				}}
				onFocus={(event) => {
					focused.current = true;
					if (long)
						whenKeyboardIsUp(() => {
							if (focused.current) reveal?.(field.current);
						});
					props.onFocus?.(event);
				}}
				style={[styles.input, long && styles.inputLong, { maxHeight }]}
				value={value}
			/>
		</View>
	);
}

export function Choices({
	label,
	value,
	options,
	onChange,
	first,
}: {
	label: string;
	value: string;
	options: readonly { value: string; label: string }[];
	onChange: (value: string) => void;
	/** Em lista longa, quantas aparecem antes de "Ver todas". */
	first?: number;
}) {
	const [all, setAll] = useState(first === undefined);
	// Valor escrito no site, fora da lista: continua visível.
	const known =
		value === "" || options.some((option) => option.value === value)
			? options
			: [{ value, label: value }, ...options];
	const shown = all
		? known
		: known.filter((option, index) =>
				value ? option.value === value : index < (first ?? 0),
			);
	return (
		<View style={styles.field}>
			<Text style={text.label}>{label}</Text>
			{/* Quebra linha em vez de rolar: no painel nativo do iOS, a lista rolável sai do lugar. */}
			<View style={styles.chips}>
				{shown.map((option) => {
					const selected = option.value === value;
					return (
						<Touchable
							key={option.value}
							accessibilityRole="radio"
							accessibilityState={{ selected }}
							haptic
							onPress={() => {
								onChange(option.value);
								if (first !== undefined) setAll(false);
							}}
							style={[styles.chip, selected && styles.chipOn]}
						>
							<Text style={[styles.chipLabel, selected && styles.chipLabelOn]}>
								{option.label}
							</Text>
						</Touchable>
					);
				})}
				{all ? null : (
					<Touchable onPress={() => setAll(true)} style={styles.chip}>
						<Text style={[styles.chipLabel, styles.chipMore]}>
							{value ? "Trocar" : "Ver todas"}
						</Text>
					</Touchable>
				)}
			</View>
		</View>
	);
}

export function SwitchField({
	label,
	hint,
	value,
	onChange,
}: {
	label: string;
	hint?: string;
	value: boolean;
	onChange: (value: boolean) => void;
}) {
	return (
		<View style={styles.switchRow}>
			<View style={styles.flex}>
				<Text style={text.body}>{label}</Text>
				{hint ? <Text style={text.small}>{hint}</Text> : null}
			</View>
			<Switch
				accessibilityLabel={label}
				onValueChange={(next) => {
					tap();
					onChange(next);
				}}
				// O Switch do iOS vem preso ao topo da linha.
				style={styles.switch}
				thumbColor={color.onPrimary}
				trackColor={{ false: color.muted, true: color.primaryStrong }}
				value={value}
			/>
		</View>
	);
}

/** Retrato: tocar escolhe uma foto do aparelho e já envia. */
export function ImageField({
	uri,
	name,
	fallback,
	icon,
	onChange,
}: {
	uri: string;
	name: string;
	fallback?: ImageSource;
	icon?: IconName;
	onChange: (image: { imageUrl: string; imageAssetId?: string }) => void;
}) {
	const { active } = useCampaign();
	const userId = useUserId();
	const toast = useToast();
	const [busy, setBusy] = useState(false);

	async function choose() {
		if (!active) return;
		try {
			const image = await pickImage({ max: 1200 });
			if (!image) return;
			setBusy(true);
			const saved = await addToGallery(
				{ ...image, name: name.trim() || image.name },
				active,
				userId,
			);
			onChange({ imageUrl: saved.url, imageAssetId: saved.id });
		} catch (error) {
			toast.fail(error);
		} finally {
			setBusy(false);
		}
	}

	return (
		<View style={styles.photo}>
			<Avatar fallback={fallback} icon={icon} name={name} size={92} uri={uri} />
			<View style={styles.photoActions}>
				<Button
					busy={busy}
					icon="image-outline"
					label={uri ? "Trocar imagem" : "Escolher imagem"}
					onPress={() => void choose()}
					style={styles.flex}
					variant="soft"
				/>
				{uri ? (
					<IconButton
						icon="trash-outline"
						label="Tirar imagem"
						onPress={() => onChange({ imageUrl: "", imageAssetId: "" })}
						tint={color.mutedForeground}
					/>
				) : null}
			</View>
		</View>
	);
}

/** Número com teclado numérico; vazio vale zero. */
export function NumberField({
	label,
	value,
	onChange,
}: {
	label: string;
	value: number;
	onChange: (value: number) => void;
}) {
	const [draft, setDraft] = useState<string | null>(null);
	return (
		<TextField
			keyboardType="numbers-and-punctuation"
			label={label}
			onBlur={() => setDraft(null)}
			onChange={(next) => {
				setDraft(next);
				const number = Number(next.replace(",", "."));
				onChange(Number.isFinite(number) ? number : 0);
			}}
			half
			selectTextOnFocus
			value={draft ?? String(value)}
		/>
	);
}

export function Fields({
	fields,
	values,
	onChange,
}: {
	fields: readonly FieldSpec[];
	values: Values;
	onChange: (key: string, value: unknown) => void;
}) {
	// Vazio, ainda ocuparia o espaço de um campo na linha.
	if (!fields.length) return null;
	return (
		<View style={styles.fields}>
			{fields.map((field) => {
				const value = values[field.key];
				const string =
					value === undefined || value === null ? "" : String(value);
				if (field.type === "switch")
					return (
						<SwitchField
							key={field.key}
							label={field.label}
							onChange={(next) => onChange(field.key, next)}
							value={value === true}
						/>
					);
				if (field.type === "select")
					return (
						<Choices
							key={field.key}
							label={field.label}
							onChange={(next) => onChange(field.key, next)}
							options={field.options ?? []}
							value={string}
						/>
					);
				if (field.type === "number")
					return (
						<NumberField
							key={field.key}
							label={field.label}
							onChange={(next) => onChange(field.key, next)}
							value={Number(value) || 0}
						/>
					);
				return (
					<TextField
						key={field.key}
						label={field.label}
						long={field.type === "long"}
						onChange={(next) => onChange(field.key, next)}
						half={field.type === "short"}
						value={string}
					/>
				);
			})}
		</View>
	);
}

/**
 * Moldura dos formulários: título e Salvar sempre à vista, etapas no topo e o
 * teclado sem cobrir o campo em edição.
 */
export function FormFrame<T extends string>({
	title,
	steps,
	step,
	onStep,
	busy,
	canSave,
	saveLabel = "Salvar",
	dirty,
	onSave,
	onClose,
	art,
	tint = color.primary,
	children,
}: {
	title: string;
	steps: readonly { value: T; label: string }[];
	step: T;
	onStep: (step: T) => void;
	busy: boolean;
	canSave: boolean;
	saveLabel?: string;
	dirty: boolean;
	onSave: () => void;
	onClose: () => void;
	/** Cena atrás do título. Muda com o que está sendo escrito. */
	art?: ImageSource;
	tint?: string;
	children: ReactNode;
}) {
	const insets = useSafeAreaInsets();
	const list = useRef<ScrollView>(null);
	const offset = useRef(0);
	function reveal(field: View | null) {
		const keyboard = Keyboard.metrics();
		if (!keyboard) return;
		field?.measureInWindow((_x, y, _width, height) => {
			const hidden = y + height + 12 - keyboard.screenY;
			if (hidden > 0)
				list.current?.scrollTo({ y: offset.current + hidden, animated: true });
		});
	}
	function close() {
		if (!dirty) return onClose();
		Alert.alert(
			"Descartar o que mudou?",
			"As alterações ainda não foram salvas.",
			[
				{ text: "Continuar editando", style: "cancel" },
				{ text: "Descartar", style: "destructive", onPress: onClose },
			],
		);
	}
	return (
		<KeyboardAvoidingView
			// No iOS quem abre espaço é a própria lista: só ela rola até o texto longo.
			behavior="height"
			enabled={Platform.OS !== "ios"}
			style={styles.screen}
		>
			{art ? (
				<View
					pointerEvents="none"
					style={[styles.scene, { height: insets.top + 190 }]}
				>
					<Image
						accessible={false}
						contentFit="cover"
						source={art}
						style={StyleSheet.absoluteFill}
						transition={260}
					/>
					<LinearGradient
						colors={[
							"hsla(253, 17%, 5%, 0.5)",
							"hsla(253, 17%, 5%, 0.66)",
							color.background,
						]}
						locations={[0, 0.45, 1]}
						style={StyleSheet.absoluteFill}
					/>
					<LinearGradient
						colors={[fade(tint, 0.3), fade(tint, 0)]}
						style={StyleSheet.absoluteFill}
					/>
				</View>
			) : null}
			<View style={[styles.top, { paddingTop: insets.top + 6 }]}>
				<IconButton icon="close" label="Fechar" onPress={close} />
				<Text
					accessibilityRole="header"
					maxFontSizeMultiplier={1.2}
					numberOfLines={1}
					style={[text.heading, styles.flex, art ? styles.sceneTitle : null]}
				>
					{title}
				</Text>
				<Button
					busy={busy}
					disabled={!canSave}
					label={saveLabel}
					onPress={onSave}
					style={styles.save}
				/>
			</View>
			{steps.length > 1 ? (
				<View style={styles.steps}>
					<Segments
						onChange={(next) => {
							offset.current = 0;
							onStep(next);
						}}
						options={steps}
						value={step}
					/>
				</View>
			) : null}
			<ScrollView
				ref={list}
				key={step}
				automaticallyAdjustKeyboardInsets
				onScroll={({ nativeEvent }) => {
					offset.current = nativeEvent.contentOffset.y;
				}}
				scrollEventThrottle={16}
				contentContainerStyle={[
					styles.body,
					{ paddingBottom: insets.bottom + 24 },
				]}
				keyboardDismissMode="interactive"
				keyboardShouldPersistTaps="handled"
			>
				<RevealField value={reveal}>{children}</RevealField>
			</ScrollView>
		</KeyboardAvoidingView>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	screen: { flex: 1, backgroundColor: color.background },
	top: {
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		paddingLeft: 6,
		paddingRight: gutter,
		paddingBottom: 10,
	},
	scene: { position: "absolute", top: 0, left: 0, right: 0 },
	sceneTitle: { fontFamily: font.display, fontSize: 19 },
	photo: { flexDirection: "row", alignItems: "center", gap: 14 },
	photoActions: {
		flex: 1,
		flexDirection: "row",
		alignItems: "center",
		gap: 4,
	},
	save: { minHeight: touch, paddingHorizontal: 16 },
	steps: { paddingHorizontal: gutter, paddingBottom: 8 },
	body: { gap: 14, paddingHorizontal: gutter, paddingTop: 8 },
	fields: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
	field: { width: "100%", gap: 6 },
	half: { width: undefined, flexBasis: "45%", flexGrow: 1 },
	input: {
		minHeight: 46,
		paddingHorizontal: 13,
		paddingVertical: 10,
		borderRadius: radius.md,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: color.border,
		backgroundColor: color.elevated,
		color: color.foreground,
		fontFamily: font.regular,
		fontSize: 16,
	},
	inputLong: { minHeight: 108, maxHeight: 260, lineHeight: 22, paddingTop: 12 },
	bleed: { marginHorizontal: -gutter },
	chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	chip: {
		minHeight: touch,
		justifyContent: "center",
		paddingHorizontal: 15,
		borderRadius: radius.pill,
		backgroundColor: color.elevated,
	},
	chipMore: { color: color.primary },
	chipOn: { backgroundColor: color.primaryStrong },
	chipLabel: {
		color: color.mutedForeground,
		fontFamily: font.medium,
		fontSize: 14,
	},
	chipLabelOn: { color: color.onPrimary },
	switch: { alignSelf: "center" },
	switchRow: {
		width: "100%",
		minHeight: 48,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
	},
});
