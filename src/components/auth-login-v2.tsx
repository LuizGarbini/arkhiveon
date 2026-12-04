import { Link, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff, Mail } from "lucide-react";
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

const AUTH_PARTICLES = [
	"left-[18%] top-[11%]",
	"left-[62%] top-[44%]",
	"left-[83%] top-[18%]",
	"left-[31%] top-[76%]",
	"left-[74%] top-[84%]",
];

export function AuthV2Layout({ children }: { children: ReactNode }) {
	return (
		<main className="relative grid min-h-svh grid-rows-[auto_1fr] [--auth-art-h:clamp(11rem,46svh,24.5rem)] [@media(max-height:640px)]:[--auth-art-h:36svh] overflow-x-hidden bg-background lg:grid-cols-[30%_minmax(0,1fr)] lg:grid-rows-1 lg:p-5">
			<div
				aria-hidden="true"
				className="pointer-events-none fixed inset-0 arcane-grid opacity-[0.035]"
			/>
			<div
				aria-hidden="true"
				className="pointer-events-none fixed -left-40 -top-52 size-[32rem] rounded-full bg-primary/10 blur-3xl"
			/>
			<div
				aria-hidden="true"
				className="pointer-events-none fixed -bottom-64 -right-48 size-[36rem] rounded-full bg-primary/5 blur-3xl"
			/>
			<div
				aria-hidden="true"
				className="pointer-events-none fixed inset-0 overflow-hidden"
			>
				{AUTH_PARTICLES.map((position) => (
					<span
						key={position}
						className={cn(
							"absolute size-1 rounded-full bg-primary/30 shadow-[0_0_14px_var(--primary)]",
							position,
						)}
					/>
				))}
			</div>
			<aside className="relative z-10 isolate flex h-(--auth-art-h) flex-col justify-between overflow-hidden [mask-image:linear-gradient(to_bottom,#000_30%,rgb(0_0_0/0.55)_62%,transparent)] lg:h-auto lg:bg-card lg:[mask-image:none] @container lg:min-h-full lg:rounded-2xl lg:border lg:border-transparent lg:p-8 lg:shadow-[0_0_0_1px_oklch(1_0_0/0.08)]">
				<Suspense fallback={null}>
					<CardArtwork />
				</Suspense>
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-0 hidden bg-gradient-to-b from-background/10 via-background/50 to-background/90 lg:block"
				/>
				<Link
					to="/"
					className="relative hidden min-h-11 w-fit items-start rounded font-display lg:inline-flex text-[1.2rem] font-bold leading-none text-foreground focus-visible:ring-2 lg:absolute lg:start-8 lg:top-8"
				>
					Arkhiveon
				</Link>
				<p className="relative hidden font-display font-bold leading-[1.1] tracking-tight text-foreground [text-shadow:0_0_20px_currentColor] lg:absolute lg:inset-x-8 lg:bottom-8 lg:block lg:text-[clamp(1.25rem,7cqi,2.25rem)]">
					Sua campanha,
					<br />
					sessão por sessão.
				</p>
			</aside>
			<section
				aria-label="Acesso à conta"
				className="relative z-10 flex items-start justify-center px-6 pt-2 pb-10 lg:items-center lg:px-8 lg:py-10"
			>
				<div className="relative w-full lg:max-w-[27rem] lg:rounded-2xl lg:border lg:border-transparent lg:bg-card/80 lg:p-10 lg:shadow-[0_0_0_1px_oklch(1_0_0/0.08),0_25px_50px_-12px_oklch(0_0_0/0.6)] lg:backdrop-blur-md">
					<span
						aria-hidden="true"
						className="pointer-events-none absolute start-3 top-3 hidden size-5 lg:block border-s border-t border-foreground/55"
					/>
					<span
						aria-hidden="true"
						className="pointer-events-none absolute bottom-3 end-3 hidden size-5 lg:block border-b border-e border-foreground/55"
					/>
					<div className="mx-auto w-full max-w-[24rem] lg:max-w-[22rem]">{children}</div>
				</div>
			</section>
		</main>
	);
}

/** No mobile o dado fica no centro do redemoinho da arte do topo. */
export const AUTH_DIE_IN_SWIRL =
	"max-lg:absolute max-lg:inset-x-0 max-lg:top-[calc(var(--auth-art-h)*-0.5-2.25rem)] max-lg:mb-0";

/** Nome da marca acima do formulário no mobile (no desktop ele fica no painel lateral). */
export function AuthMobileWordmark() {
	return (
		<Link
			to="/"
			className="inline-flex min-h-11 items-center rounded font-display text-2xl font-bold uppercase tracking-[0.18em] text-foreground focus-visible:ring-2 lg:hidden"
		>
			Arkhiveon
		</Link>
	);
}

export type AuthDieState = "idle" | "rolling" | "success" | "error";

export function AuthDie({
	state,
	className,
}: {
	state: AuthDieState;
	className?: string;
}) {
	const messages = {
		idle: "",
		rolling: "Autenticando…",
		success: "Login aprovado. Resultado 20.",
		error: "Falha no login. Resultado 1.",
	};
	return (
		<div
			data-slot="auth-die"
			data-state={state}
			className={cn(
				"t-input relative mx-auto mb-5 size-14",
				state === "error" && "is-shaking",
				className,
			)}
		>
			<span
				aria-hidden="true"
				className={cn(
					"auth-die-face block size-full",
					state === "error"
						? "bg-destructive"
						: state === "success"
							? "bg-emerald-400/80"
							: "bg-primary",
				)}
				style={{ mask: `url(${dieUrl}) center / contain no-repeat` }}
			/>
			{(state === "success" || state === "error") && (
				<span
					aria-hidden="true"
					className={cn(
						"auth-die-result absolute inset-x-0 top-[38%] text-center text-xs font-extrabold leading-none tabular-nums",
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
	const [roll, setRoll] = useState<AuthDieState>("idle");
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
			<header className="mb-5 text-center lg:mb-6">
				<AuthDie
					state={openingGoogle ? "rolling" : roll}
					className={AUTH_DIE_IN_SWIRL}
				/>
				<AuthMobileWordmark />
				<h1 className="font-display text-2xl font-bold tracking-tight text-balance max-lg:sr-only">
					{passwordStep ? "Digite sua senha" : "Entre na sua conta"}
				</h1>
			</header>
			{passwordStep && (
				<div className="flex items-center justify-between gap-3 text-sm">
					<span className="min-w-0 text-muted-foreground [overflow-wrap:anywhere]">
						{email}
					</span>
					<Button
						type="button"
						disabled={busy}
						variant="link"
						className="min-h-11 pe-0"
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
								passwordStep ? "pe-12" : "ps-10",
							)}
							onChange={(event) => {
								clearFeedback();
								if (passwordStep) setPassword(event.target.value);
								else setEmail(event.target.value);
							}}
						/>
						{!passwordStep && (
							<Mail
								aria-hidden="true"
								size={16}
								strokeWidth={1.5}
								absoluteStrokeWidth
								className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
							/>
						)}
						{passwordStep && (
							<button
								type="button"
								aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
								aria-pressed={visible}
								className="absolute inset-y-0 end-0 grid w-12 place-items-center rounded-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2"
								onClick={() => setVisible(!visible)}
							>
								{visible ? (
									<EyeOff size={16} strokeWidth={1.5} absoluteStrokeWidth />
								) : (
									<Eye size={16} strokeWidth={1.5} absoluteStrokeWidth />
								)}
							</button>
						)}
					</div>
				</div>
				{message && (
					<p
						id={`${id}-error`}
						role="alert"
						className="text-sm text-pretty text-destructive"
					>
						{message}
					</p>
				)}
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
			<Button
				type="submit"
				disabled={busy}
				className="min-h-12 w-full font-semibold lg:min-h-11"
			>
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
						className="min-h-12 w-full gap-2 lg:min-h-11"
						onClick={openGoogle}
					>
						<GoogleMark />
						<span className="lg:hidden">Google</span>
						<span className="max-lg:hidden">Continuar com o Google</span>
					</Button>
					{providerError && (
						<p role="alert" className="text-sm text-pretty text-destructive">
							{providerError}
						</p>
					)}
					<Button
						type="button"
						variant="link"
						disabled={busy}
						className="mt-3 min-h-11 w-full max-lg:text-foreground max-lg:underline max-lg:underline-offset-4"
						onClick={onRegister}
					>
						Criar conta
					</Button>
				</>
			)}
		</form>
	);
}

function GoogleMark() {
	return (
		<svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0">
			<path
				fill="#4285F4"
				d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.57-5.17 3.57-8.81Z"
			/>
			<path
				fill="#34A853"
				d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.72-4.95H1.27v3.11A12 12 0 0 0 12 24Z"
			/>
			<path
				fill="#FBBC05"
				d="M5.28 14.28a7.2 7.2 0 0 1 0-4.56V6.61H1.27a12 12 0 0 0 0 10.78l4.01-3.11Z"
			/>
			<path
				fill="#EA4335"
				d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44A11.53 11.53 0 0 0 12 0 12 12 0 0 0 1.27 6.61l4.01 3.11C6.22 6.88 8.87 4.77 12 4.77Z"
			/>
		</svg>
	);
}
