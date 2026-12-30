import { Loader2, Mail, UserPlus } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import {
	adminGrantUserFeature,
	normalizeAdminEmail,
} from "@/lib/admin/admin-api";
import { AdminApiError, adminErrorMessage } from "@/lib/admin/admin-errors";
import { cn } from "@/lib/utils";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const focusRing =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const inputClass =
	"placeholder:text-muted-foreground! aria-invalid:border-primary! aria-invalid:ring-primary/30! dark:aria-invalid:border-primary!";

const secondaryButton =
	"inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-secondary px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-60";

/**
 * Formulário "Liberar acesso": Mesa V2 por pessoa, pelo e-mail exato de uma
 * conta confirmada. Quem é liberado vê a Mesa V2 em qualquer mesa de que
 * participe, mesmo com a mesa desligada.
 */
export function GrantFeatureForm({
	onGranted,
	onCancel,
	autoFocus = false,
}: {
	/** Chamado depois de liberar, para a tela recarregar as listas. */
	onGranted: () => unknown;
	onCancel?: () => void;
	autoFocus?: boolean;
}) {
	const toast = useToast();
	const emailId = useId();
	const errorId = useId();

	const [email, setEmail] = useState("");
	const [formError, setFormError] = useState<string | null>(null);
	const [granting, setGranting] = useState(false);

	const handleGrant = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (granting) return;
		const normalized = normalizeAdminEmail(email);
		if (!normalized) {
			setFormError("Informe o e-mail da conta.");
			return;
		}
		if (!EMAIL_PATTERN.test(normalized)) {
			setFormError("Informe um e-mail válido.");
			return;
		}
		setFormError(null);
		setGranting(true);
		try {
			const result = await adminGrantUserFeature(normalized, "vtt_v2");
			if (result?.alreadyGranted) {
				setFormError("Esta conta já tem a Mesa V2.");
				return;
			}
			setEmail("");
			toast.info({
				title: "Mesa V2 liberada",
				description: `${result?.email || normalized} já vê a Mesa V2.`,
				noBlur: true,
				closeTouch: true,
			});
			await onGranted();
		} catch (cause) {
			if (cause instanceof AdminApiError && cause.kind === "not_found") {
				setFormError(
					"Conta não encontrada ou com e-mail ainda não confirmado.",
				);
				return;
			}
			setFormError(adminErrorMessage(cause));
		} finally {
			setGranting(false);
		}
	};

	return (
		<div data-admin-section="feature-users">
			<h2 className="text-base font-semibold text-foreground">
				Liberar a Mesa V2 para uma pessoa
			</h2>
			<p className="mt-1 max-w-2xl text-sm text-muted-foreground">
				Quem é liberado vê a Mesa V2 em qualquer mesa de que participe, mesmo
				com a mesa desligada. Informe o e-mail exato de uma conta confirmada.
				Para liberar uma mesa inteira, use os switches da tabela.
			</p>
			<form
				onSubmit={handleGrant}
				noValidate
				className="mt-4"
				data-feature-grant-form=""
			>
				<label
					htmlFor={emailId}
					className="text-xs font-medium text-muted-foreground"
				>
					E-mail da pessoa
				</label>
				<div className="mt-1.5 flex flex-col gap-2 md:flex-row md:items-center">
					<div className="relative min-w-0 flex-1">
						<Mail
							className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
							strokeWidth={1.5}
						/>
						<Input
							id={emailId}
							type="email"
							inputMode="email"
							autoComplete="off"
							placeholder="beta.tester@exemplo.com"
							value={email}
							onChange={(e) => {
								setEmail(e.target.value);
								if (formError) setFormError(null);
							}}
							aria-invalid={formError ? true : undefined}
							aria-describedby={formError ? errorId : undefined}
							disabled={granting}
							// O painel abre a pedido de quem clicou em "Liberar acesso": o foco acompanha a ação.
							autoFocus={autoFocus}
							className={cn("pl-9", inputClass)}
						/>
					</div>
					<button
						type="submit"
						disabled={granting}
						aria-busy={granting || undefined}
						data-feature-grant-button=""
						className={cn(
							"inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-transparent bg-primary bg-none px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-60",
							focusRing,
						)}
					>
						{granting ? (
							<Loader2
								className="size-4 animate-spin"
								strokeWidth={1.5}
								aria-hidden="true"
							/>
						) : (
							<UserPlus className="size-4" strokeWidth={1.5} />
						)}
						{granting ? "Liberando..." : "Liberar Mesa V2"}
					</button>
					{onCancel ? (
						<button
							type="button"
							onClick={onCancel}
							disabled={granting}
							data-feature-grant-cancel=""
							className={cn(secondaryButton, focusRing)}
						>
							Fechar
						</button>
					) : null}
				</div>
				{formError ? (
					<p
						id={errorId}
						role="alert"
						data-feature-form-error=""
						className="mt-2 text-sm text-foreground"
					>
						{formError}
					</p>
				) : null}
			</form>
		</div>
	);
}
