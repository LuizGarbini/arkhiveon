import { Link, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff } from "lucide-react";
import {
	type FormEvent,
	lazy,
	type ReactNode,
	Suspense,
	useCallback,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import dieUrl from "@/logo.svg";

const CardArtwork = lazy(() =>
	import("./discord-dither-shader").then((module) => ({
		default: module.DiscordDitherShader,
	})),
);

export const loginSchema = z.object({
	email: z.string().min(1, "Email é obrigatório").email("Email inválido"),
	password: z.string().min(8, "Mínimo de 8 caracteres"),
});

export function AuthV2Layout({ children }: { children: ReactNode }) {
	return (
		<main className="grid min-h-svh bg-background p-4 md:grid-cols-[30%_1fr] md:p-5">
			<aside className="relative isolate flex min-h-40 flex-col justify-between overflow-hidden rounded-2xl border border-border/70 bg-card p-6 md:min-h-full md:p-8">
				<Suspense fallback={null}>
					<CardArtwork />
				</Suspense>
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-0 bg-gradient-to-b from-background/10 via-background/50 to-background/90"
				/>
				<Link
					to="/"
					className="relative inline-flex min-h-11 w-fit items-start rounded font-display text-[1.2rem] font-bold leading-none text-foreground focus-visible:ring-2 md:absolute md:left-8 md:top-8"
				>
					Arkhiveon
				</Link>
				<p className="relative font-display text-2xl font-bold tracking-tight text-foreground [text-shadow:0_0_20px_currentColor] md:absolute md:bottom-8 md:left-8 md:text-4xl">
					Sua campanha,
					<br />
					sessão por sessão.
				</p>
			</aside>
			<section
				aria-label="Acesso à conta"
				className="flex items-center justify-center px-3 py-10 md:px-8"
			>
				<div className="w-full max-w-[22rem]">{children}</div>
			</section>
		</main>
	);
}

export type AuthDieState = "idle" | "rolling" | "success" | "error";

export function AuthDie({ state }: { state: AuthDieState }) {
	const messages = {
		idle: "",
		rolling: "Autenticando…",
		success: "Login aprovado. Resultado 20.",
		error: "Falha no login. Resultado 1.",
	};
	return (
		<div
			data-slot="auth-die"
			className={cn(
				"t-input relative mx-auto mb-5 size-14",
				state === "error" && "is-shaking",
			)}
		>
			<span
				aria-hidden="true"
				className={cn(
					"block size-full",
					state === "error"
						? "bg-destructive"
						: state === "success"
							? "bg-emerald-400/80"
							: "bg-primary",
					state === "rolling" && "motion-safe:animate-spin",
				)}
				style={{ mask: `url(${dieUrl}) center / contain no-repeat` }}
			/>
			{(state === "success" || state === "error") && (
				<span
					aria-hidden="true"
					className={cn(
						"absolute inset-x-0 top-[38%] text-center text-[11px] font-extrabold leading-none tabular-nums",
						state === "success"
							? "text-emerald-950"
							: "text-primary-foreground",
					)}
				>
					{state === "success" ? "20" : "1"}
				</span>
			)}
			<output className="sr-only">{messages[state]}</output>
		</div>
	);
}

export function LoginV2({
	onForgot,
	onRegister,
}: {
	onForgot: () => void;
	onRegister: () => void;
}) {
	const { signIn, signInWithOAuth, session, loading } = useAuth();
	const navigate = useNavigate();
	const id = useId();
	const [passwordStep, setPasswordStep] = useState(false);
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [visible, setVisible] = useState(false);
	const [roll, setRoll] = useState<Roll>("idle");
	const [message, setMessage] = useState("");
	const [providerError, setProviderError] = useState("");
	const [openingGoogle, setOpeningGoogle] = useState(false);
	const inFlight = useRef(false);
	const focusPassword = useCallback(
		(input: HTMLInputElement | null) => input?.focus(),
		[],
	);
	const busy = roll === "rolling" || roll === "success" || openingGoogle;

	useEffect(() => {
		if (loading || !session || roll === "rolling") return;
		if (roll !== "success") {
			void navigate({ to: "/dashboard", replace: true });
			return;
		}
		const timer = window.setTimeout(
			() => void navigate({ to: "/dashboard", replace: true }),
			800,
		);
		return () => window.clearTimeout(timer);
	}, [loading, navigate, roll, session]);

	function clearFeedback() {
		setMessage("");
		setProviderError("");
		setRoll("idle");
	}

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (inFlight.current || busy) return;
		clearFeedback();
		if (!passwordStep) {
			const result = loginSchema.shape.email.safeParse(email.trim());
			if (!result.success) {
				setMessage("Informe um e-mail válido.");
				return;
			}
			setEmail(result.data);
			setPasswordStep(true);
			return;
		}
		const result = loginSchema.shape.password.safeParse(password);
		if (!result.success) {
			setMessage(result.error.issues[0].message);
			setRoll("error");
			return;
		}
		inFlight.current = true;
		setRoll("rolling");
		try {
			const error = await signIn(email, password);
			if (error) {
				setRoll("error");
				setMessage(
					/invalid login credentials/i.test(error)
						? "E-mail ou senha incorretos."
						: error,
				);
			} else {
				setRoll("success");
			}
		} catch {
			setRoll("error");
			setMessage("Falha de conexão. Tente novamente.");
		} finally {
			inFlight.current = false;
		}
	}

	async function openGoogle() {
		if (inFlight.current || busy) return;
		clearFeedback();
		inFlight.current = true;
		setOpeningGoogle(true);
		try {
			const error = await signInWithOAuth("google");
			if (error) {
				setRoll("error");
				setProviderError(error);
			}
		} catch {
			setRoll("error");
			setProviderError(
				"Não foi possível entrar com o Google. Tente novamente.",
			);
		} finally {
			inFlight.current = false;
			setOpeningGoogle(false);
		}
	}

	const inputId = id + (passwordStep ? "-password" : "-email");
	return (
		<form noValidate onSubmit={submit} className="space-y-3">
			<header className="mb-6 text-center">
				<AuthDie state={openingGoogle ? "rolling" : roll} />
				<h1 className="font-display text-2xl font-bold tracking-tight">
					{passwordStep ? "Digite sua senha" : "Entre na sua conta"}
				</h1>
			</header>
			{passwordStep && (
				<div className="flex items-center justify-between gap-3 text-sm">
					<span className="break-all text-muted-foreground">{email}</span>
					<Button
						type="button"
						disabled={busy}
						variant="link"
						className="min-h-11"
						onClick={() => {
							clearFeedback();
							setPassword("");
							setVisible(false);
							setPasswordStep(false);
						}}
					>
						Alterar
					</Button>
				</div>
			)}
			<div className="space-y-1.5">
				<Label htmlFor={inputId}>{passwordStep ? "Senha" : "E-mail"}</Label>
				<div
					className={cn(
						"overflow-hidden rounded-lg border border-border bg-card focus-within:ring-2 focus-within:ring-primary/50",
						message && "border-destructive",
					)}
				>
					<div className="relative">
						<Input
							key={inputId}
							id={inputId}
							name={passwordStep ? "password" : "email"}
							ref={passwordStep ? focusPassword : undefined}
							type={passwordStep ? (visible ? "text" : "password") : "email"}
							autoComplete={passwordStep ? "current-password" : "username"}
							value={passwordStep ? password : email}
							readOnly={busy}
							placeholder={passwordStep ? "Sua senha" : "voce@exemplo.com"}
							aria-invalid={Boolean(message)}
							aria-describedby={message ? `${id}-error` : undefined}
							className={cn(
								"h-12 border-0 bg-transparent shadow-none focus-visible:ring-0",
								passwordStep && "pr-12",
							)}
							onChange={(event) => {
								clearFeedback();
								if (passwordStep) setPassword(event.target.value);
								else setEmail(event.target.value);
							}}
						/>
						{passwordStep && (
							<button
								type="button"
								aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
								aria-pressed={visible}
								className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-lg text-muted-foreground focus-visible:ring-2"
								onClick={() => setVisible(!visible)}
							>
								{visible ? <EyeOff size={16} /> : <Eye size={16} />}
							</button>
						)}
					</div>
					{message && (
						<p
							id={`${id}-error`}
							role="alert"
							className="px-3 pb-2 text-sm text-destructive"
						>
							{message}
						</p>
					)}
				</div>
			</div>
			{passwordStep && (
				<Button
					type="button"
					variant="link"
					disabled={busy}
					className="min-h-11 justify-start px-0"
					onClick={onForgot}
				>
					Esqueci minha senha
				</Button>
			)}
			<Button type="submit" disabled={busy} className="min-h-11 w-full">
				{passwordStep ? "Entrar" : "Continuar"}
			</Button>
			{!passwordStep && (
				<>
					<div className="flex items-center gap-3 py-2 text-xs text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
						ou entre com
					</div>
					<Button
						type="button"
						variant="outline"
						disabled={busy}
						className="min-h-11 w-full"
						onClick={openGoogle}
					>
						Continuar com o Google
					</Button>
					{providerError && (
						<p role="alert" className="text-sm text-destructive">
							{providerError}
						</p>
					)}
					<Button
						type="button"
						variant="link"
						disabled={busy}
						className="min-h-11 w-full"
						onClick={onRegister}
					>
						Criar conta
					</Button>
				</>
			)}
		</form>
	);
}
