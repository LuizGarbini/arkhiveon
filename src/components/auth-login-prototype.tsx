// Protótipo local: o D20 comunica o resultado do login nos três cenários?
import { useNavigate } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { AuthContext, useAuth } from "@/lib/auth";
import { Button } from "./ui/button";

const scenarios = {
	approved: "Login aprovado",
	rejected: "Senha incorreta",
	offline: "Falha de conexão",
};
export type LoginScenario = keyof typeof scenarios;
const order: LoginScenario[] = ["approved", "rejected", "offline"];

export default function LoginPrototype({
	variant,
	children,
}: {
	variant: LoginScenario;
	children: ReactNode;
}) {
	const auth = useAuth();
	const navigate = useNavigate({ from: "/auth" });
	const [attempt, setAttempt] = useState(0);
	const cycle = useCallback(
		(direction: number) => {
			const index =
				(order.indexOf(variant) + direction + order.length) % order.length;
			void navigate({
				search: (prev) => ({ ...prev, variant: order[index] }),
				replace: true,
			});
		},
		[navigate, variant],
	);

	useEffect(() => {
		function onKey(event: KeyboardEvent) {
			if (
				event.defaultPrevented ||
				event.altKey ||
				event.ctrlKey ||
				event.metaKey ||
				event.shiftKey
			)
				return;
			if (
				event.target instanceof HTMLElement &&
				(event.target.isContentEditable ||
					event.target.closest("input, textarea, select"))
			)
				return;
			if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
			event.preventDefault();
			cycle(event.key === "ArrowLeft" ? -1 : 1);
		}
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [cycle]);

	async function simulateLogin() {
		await new Promise((resolve) => window.setTimeout(resolve, 1000));
		if (variant === "offline") throw new Error("offline");
		return variant === "rejected" ? "Invalid login credentials" : null;
	}
	const simulateForm = async () => null;

	return (
		<div className="pb-24">
			<AuthContext.Provider
				value={{
					...auth,
					user: null,
					session: null,
					loading: false,
					signIn: simulateLogin,
					signUp: simulateForm,
					resetPassword: simulateForm,
					updatePassword: simulateForm,
					signInWithOAuth: async () =>
						"Use o login por e-mail neste protótipo.",
				}}
			>
				<div key={variant + attempt}>{children}</div>
			</AuthContext.Provider>
			<nav
				aria-label="Cenários do protótipo de login"
				className="fixed inset-x-0 bottom-3 z-50 mx-auto flex w-fit max-w-full items-center gap-1 rounded-2xl border border-border/70 bg-card-elevated/95 px-2 shadow-lg backdrop-blur-md"
			>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="size-11"
					aria-label="Cenário anterior"
					onClick={() => cycle(-1)}
				>
					<ChevronLeft />
				</Button>
				<div aria-live="polite" className="py-2 text-center">
					<p className="text-xs text-muted-foreground">
						Teste local · Dados fictícios
					</p>
					<p className="text-sm font-semibold">{scenarios[variant]}</p>
				</div>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="size-11"
					aria-label="Próximo cenário"
					onClick={() => cycle(1)}
				>
					<ChevronRight />
				</Button>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="size-11"
					aria-label="Reiniciar simulação"
					title="Reiniciar simulação"
					onClick={() => setAttempt((n) => n + 1)}
				>
					<RotateCcw />
				</Button>
			</nav>
		</div>
	);
}
