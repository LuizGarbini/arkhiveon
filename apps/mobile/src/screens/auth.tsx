import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { useRef, useState, useSyncExternalStore } from "react";
import {
	Keyboard,
	KeyboardAvoidingView,
	Platform,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MestreVinte } from "../mestre";
import {
	sendPasswordReset,
	signIn,
	signInWithGoogle,
	signUp,
} from "../session";
import { color, font, gutter, radius, text } from "../theme";
import { Button, Touchable } from "../ui";

type Mode = "login" | "register" | "forgot";

const copy: Record<Mode, { title: string; subtitle: string; submit: string }> =
	{
		login: {
			title: "Sua mesa, no bolso",
			subtitle: "Entre para abrir suas fichas e campanhas.",
			submit: "Entrar",
		},
		register: {
			title: "Crie sua conta",
			subtitle: "Leva menos de um minuto.",
			submit: "Criar conta",
		},
		forgot: {
			title: "Recuperar senha",
			subtitle: "Enviamos um link para você criar uma nova.",
			submit: "Enviar link",
		},
	};

let keyboardOpen = false;

/** Avisa quando o teclado sobe ou desce; no iPhone, já no começo do movimento. */
function watchKeyboard(changed: () => void) {
	const when = Platform.OS === "ios" ? "keyboardWill" : "keyboardDid";
	const subscriptions = [
		Keyboard.addListener(`${when}Show`, () => {
			keyboardOpen = true;
			changed();
		}),
		Keyboard.addListener(`${when}Hide`, () => {
			keyboardOpen = false;
			changed();
		}),
	];
	return () => {
		for (const subscription of subscriptions) subscription.remove();
	};
}

export function AuthScreen() {
	const typing = useSyncExternalStore(watchKeyboard, () => keyboardOpen);
	const [mode, setMode] = useState<Mode>("login");
	// Os campos guardam o próprio texto: sem `value`, redesenhar a tela num
	// aparelho lento não tem como reescrever o que a pessoa digitou.
	const typed = useRef({ name: "", email: "", password: "" });
	const [visible, setVisible] = useState(false);
	const [busy, setBusy] = useState<"form" | "google" | null>(null);
	const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(
		null,
	);
	const emailInput = useRef<TextInput>(null);
	const passwordInput = useRef<TextInput>(null);

	function go(next: Mode) {
		// Estes campos saem da tela e voltam vazios.
		if (next !== "register") typed.current.name = "";
		if (next === "forgot") typed.current.password = "";
		setMode(next);
		setNotice(null);
	}

	async function run(kind: "form" | "google", job: () => Promise<void>) {
		if (busy) return;
		setBusy(kind);
		setNotice(null);
		try {
			await job();
		} catch {
			setNotice({ text: "Sem conexão. Tente de novo.", ok: false });
		} finally {
			setBusy(null);
		}
	}

	function submit() {
		const name = typed.current.name.trim();
		const address = typed.current.email.trim();
		const { password } = typed.current;
		const problem = !/^\S+@\S+\.\S+$/.test(address)
			? "Confira o e-mail."
			: mode === "register" && name.length < 2
				? "Diga como a mesa deve chamar você."
				: mode === "register" && password.length < 8
					? "A senha precisa de pelo menos 8 caracteres."
					: mode === "login" && !password
						? "Digite sua senha."
						: null;
		if (problem) {
			setNotice({ text: problem, ok: false });
			return;
		}
		void run("form", async () => {
			if (mode === "login") {
				const error = await signIn(address, password);
				if (error) setNotice({ text: error, ok: false });
			} else if (mode === "register") {
				const { error, confirm } = await signUp(name, address, password);
				if (error) setNotice({ text: error, ok: false });
				else if (confirm)
					setNotice({
						text: "Conta criada. Abra o link que enviamos por e-mail e depois entre aqui.",
						ok: true,
					});
			} else {
				const error = await sendPasswordReset(address);
				setNotice(
					error
						? { text: error, ok: false }
						: {
								text: "Se o e-mail tiver uma conta, o link já está a caminho.",
								ok: true,
							},
				);
			}
		});
	}

	return (
		<View style={styles.screen}>
			<LinearGradient
				colors={[color.heroFrom, color.heroTo, color.background]}
				locations={[0, 0.35, 0.62]}
				style={StyleSheet.absoluteFill}
			/>
			<SafeAreaView style={styles.flex}>
				<KeyboardAvoidingView
					behavior={Platform.OS === "ios" ? "padding" : undefined}
					style={styles.flex}
				>
					<ScrollView
						contentContainerStyle={styles.content}
						keyboardShouldPersistTaps="handled"
					>
						<View style={styles.brand}>
							<MestreVinte
								pose="acenar"
								size={typing ? 110 : mode === "register" ? 190 : 230}
							/>
							<Text accessibilityRole="header" style={styles.title}>
								{copy[mode].title}
							</Text>
							<Text style={styles.subtitle}>{copy[mode].subtitle}</Text>
						</View>
						<View style={styles.form}>
							{mode === "register" ? (
								<TextInput
									accessibilityLabel="Nome"
									autoComplete="name"
									onSubmitEditing={() => emailInput.current?.focus()}
									returnKeyType="next"
									submitBehavior="submit"
									onChangeText={(value) => {
										typed.current.name = value;
									}}
									placeholder="Seu nome"
									placeholderTextColor={color.mutedForeground}
									style={styles.input}
									textContentType="name"
								/>
							) : null}
							<TextInput
								accessibilityLabel="E-mail"
								ref={emailInput}
								autoCapitalize="none"
								autoComplete="email"
								autoCorrect={false}
								keyboardType="email-address"
								onChangeText={(value) => {
									typed.current.email = value;
								}}
								onSubmitEditing={() =>
									mode === "forgot" ? submit() : passwordInput.current?.focus()
								}
								placeholder="E-mail"
								placeholderTextColor={color.mutedForeground}
								returnKeyType={mode === "forgot" ? "send" : "next"}
								style={styles.input}
								textContentType="username"
							/>
							{mode === "forgot" ? null : (
								<View>
									<TextInput
										ref={passwordInput}
										accessibilityLabel="Senha"
										autoCapitalize="none"
										autoComplete={
											mode === "login" ? "current-password" : "new-password"
										}
										onChangeText={(value) => {
											typed.current.password = value;
										}}
										onSubmitEditing={submit}
										placeholder="Senha"
										placeholderTextColor={color.mutedForeground}
										returnKeyType="go"
										secureTextEntry={!visible}
										style={[styles.input, styles.passwordInput]}
										// "newPassword" faz o iPhone engolir letras e mostrar a senha.
										textContentType="password"
									/>
									<Touchable
										accessibilityLabel={
											visible ? "Ocultar senha" : "Mostrar senha"
										}
										onPress={() => setVisible(!visible)}
										style={styles.eye}
									>
										<Ionicons
											name={visible ? "eye-off-outline" : "eye-outline"}
											size={20}
											color={color.mutedForeground}
										/>
									</Touchable>
								</View>
							)}
							{notice ? (
								<Text
									accessibilityLiveRegion="polite"
									style={[
										text.small,
										{ color: notice.ok ? color.success : color.destructive },
									]}
								>
									{notice.text}
								</Text>
							) : null}
							<Button
								busy={busy === "form"}
								disabled={busy === "google"}
								label={copy[mode].submit}
								onPress={submit}
							/>
							{mode === "forgot" ? null : (
								<Button
									busy={busy === "google"}
									disabled={busy === "form"}
									icon="logo-google"
									label="Continuar com Google"
									onPress={() =>
										void run("google", async () => {
											const error = await signInWithGoogle();
											if (error) setNotice({ text: error, ok: false });
										})
									}
									variant="ghost"
								/>
							)}
						</View>
						<View style={styles.links}>
							{mode === "login" ? (
								<>
									<Link label="Criar conta" onPress={() => go("register")} />
									<Link label="Esqueci a senha" onPress={() => go("forgot")} />
								</>
							) : (
								<Link label="Voltar para o login" onPress={() => go("login")} />
							)}
						</View>
					</ScrollView>
				</KeyboardAvoidingView>
			</SafeAreaView>
		</View>
	);
}

function Link({ label, onPress }: { label: string; onPress: () => void }) {
	return (
		<Touchable onPress={onPress} style={styles.link}>
			<Text style={styles.linkLabel}>{label}</Text>
		</Touchable>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1 },
	screen: { flex: 1, backgroundColor: color.background },
	content: {
		flexGrow: 1,
		width: "100%",
		maxWidth: 460,
		alignSelf: "center",
		justifyContent: "center",
		gap: 24,
		padding: gutter + 8,
	},
	brand: { alignItems: "center", gap: 6 },
	title: { ...text.title, textAlign: "center" },
	subtitle: {
		...text.body,
		color: "hsla(255, 60%, 92%, 0.75)",
		textAlign: "center",
	},
	form: { gap: 10 },
	input: {
		height: 52,
		paddingHorizontal: 16,
		borderRadius: radius.md,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: color.border,
		backgroundColor: color.elevated,
		color: color.foreground,
		fontFamily: font.regular,
		fontSize: 16,
	},
	passwordInput: { paddingRight: 52 },
	eye: {
		position: "absolute",
		right: 4,
		top: 4,
		width: 44,
		height: 44,
		alignItems: "center",
		justifyContent: "center",
	},
	links: { flexDirection: "row", justifyContent: "center", gap: 12 },
	link: { minHeight: 44, justifyContent: "center", paddingHorizontal: 10 },
	linkLabel: { color: color.primary, fontFamily: font.semibold, fontSize: 14 },
});
