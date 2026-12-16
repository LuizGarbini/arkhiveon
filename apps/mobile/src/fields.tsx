import { type ReactNode, useState } from "react";
import {
	Alert,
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
import type { FieldSpec } from "./entities";
import { color, font, gutter, radius, text, touch } from "./theme";
import { Button, IconButton, Segments, Touchable, tap } from "./ui";

export type Values = Record<string, unknown>;

export function TextField({
	label,
	value,
	onChange,
	long = false,
	half = false,
	...props
}: Omit<TextInputProps, "value" | "onChangeText" | "onChange" | "style"> & {
	label: string;
	value: string;
	onChange: (value: string) => void;
	long?: boolean;
	/** Divide a linha com outro campo curto. */
	half?: boolean;
}) {
	return (
		<View style={[styles.field, half && styles.half]}>
			<Text maxFontSizeMultiplier={1.25} numberOfLines={1} style={text.label}>
				{label}
			</Text>
			<TextInput
				accessibilityLabel={label}
				multiline={long}
				onChangeText={onChange}
				placeholderTextColor={color.mutedForeground}
				selectionColor={color.primary}
				textAlignVertical={long ? "top" : "center"}
				{...props}
				style={[styles.input, long && styles.inputLong]}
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
}: {
	label: string;
	value: string;
	options: readonly { value: string; label: string }[];
	onChange: (value: string) => void;
}) {
	return (
		<View style={styles.field}>
			<Text style={text.label}>{label}</Text>
			<ScrollView
				contentContainerStyle={styles.chips}
				horizontal
				keyboardShouldPersistTaps="handled"
				showsHorizontalScrollIndicator={false}
				style={styles.bleed}
			>
				{options.map((option) => {
					const selected = option.value === value;
					return (
						<Touchable
							key={option.value}
							accessibilityRole="radio"
							accessibilityState={{ selected }}
							haptic
							onPress={() => onChange(option.value)}
							style={[styles.chip, selected && styles.chipOn]}
						>
							<Text style={[styles.chipLabel, selected && styles.chipLabelOn]}>
								{option.label}
							</Text>
						</Touchable>
					);
				})}
			</ScrollView>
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
				thumbColor={color.onPrimary}
				trackColor={{ false: color.muted, true: color.primaryStrong }}
				value={value}
			/>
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
	children: ReactNode;
}) {
	const insets = useSafeAreaInsets();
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
			behavior={Platform.OS === "ios" ? "padding" : "height"}
			style={styles.screen}
		>
			<View style={[styles.top, { paddingTop: insets.top + 6 }]}>
				<IconButton icon="close" label="Fechar" onPress={close} />
				<Text
					accessibilityRole="header"
					maxFontSizeMultiplier={1.2}
					numberOfLines={1}
					style={[text.heading, styles.flex]}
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
					<Segments onChange={onStep} options={steps} value={step} />
				</View>
			) : null}
			<ScrollView
				key={step}
				contentContainerStyle={[
					styles.body,
					{ paddingBottom: insets.bottom + 24 },
				]}
				keyboardDismissMode="interactive"
				keyboardShouldPersistTaps="handled"
			>
				{children}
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
		backgroundColor: color.elevated,
		color: color.foreground,
		fontFamily: font.regular,
		fontSize: 16,
	},
	inputLong: { minHeight: 108, maxHeight: 260, lineHeight: 22, paddingTop: 12 },
	bleed: { marginHorizontal: -gutter },
	chips: { gap: 8, paddingHorizontal: gutter },
	chip: {
		minHeight: touch,
		justifyContent: "center",
		paddingHorizontal: 15,
		borderRadius: radius.pill,
		backgroundColor: color.elevated,
	},
	chipOn: { backgroundColor: color.primaryStrong },
	chipLabel: {
		color: color.mutedForeground,
		fontFamily: font.medium,
		fontSize: 14,
	},
	chipLabelOn: { color: color.onPrimary },
	switchRow: {
		width: "100%",
		minHeight: 48,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
	},
});
