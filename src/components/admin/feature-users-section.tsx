import { Loader2, Mail, UserPlus, Users } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import {
	adminGrantUserFeature,
	adminListFeatureUsers,
	adminRevokeUserFeature,
	type FeatureUserRow,
	normalizeAdminEmail,
} from "@/lib/admin/admin-api";
import {
	AdminApiError,
	adminErrorMessage,
	isAdminPermissionError,
} from "@/lib/admin/admin-errors";
import { cn } from "@/lib/utils";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const focusRing =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const inputClass =
	"placeholder:text-muted-foreground! aria-invalid:border-primary! aria-invalid:ring-primary/30! dark:aria-invalid:border-primary!";

const secondaryButton =
	"inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-secondary px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-60";

type ListState =
	| { status: "loading" }
	| { status: "ready"; rows: FeatureUserRow[] }
	| { status: "error"; message: string; permission: boolean };

/**
 * Mesa V2 por pessoa: beta testers veem a V2 em qualquer mesa de que
 * participem, mesmo que a mesa não esteja liberada.
 */
export function FeatureUsersSection() {
	const toast = useToast();
	const emailId = useId();
	const errorId = useId();

	const [list, setList] = useState<ListState>({ status: "loading" });
	const [email, setEmail] = useState("");
	const [formError, setFormError] = useState<string | null>(null);
	const [granting, setGranting] = useState(false);
	const [revoking, setRevoking] = useState<string | null>(null);

	const loadList = useCallback(async () => {
		try {
			setList({ status: "ready", rows: await adminListFeatureUsers("vtt_v2") });
		} catch (cause) {
			setList({
				status: "error",
				message: adminErrorMessage(cause),
				permission: isAdminPermissionError(cause),
			});
		}
	}, []);

	// useEffect justificado: carga inicial da lista, que vem de um sistema
	// externo (RPC no banco). As recargas depois de liberar/tirar e o
	// "Tentar novamente" acontecem nos handlers.
	useEffect(() => {
		let active = true;
		adminListFeatureUsers("vtt_v2")
			.then((rows) => {
				if (active) setList({ status: "ready", rows });
			})
			.catch((cause: unknown) => {
				if (active) {
					setList({
						status: "error",
						message: adminErrorMessage(cause),
						permission: isAdminPermissionError(cause),
					});
				}
			});
		return () => {
			active = false;
		};
	}, []);

	const retry = () => {
		setList({ status: "loading" });
		void loadList();
	};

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
			await loadList();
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

	const revoke = async (row: FeatureUserRow) => {
		if (revoking) return;
		setRevoking(row.userId);
		try {
			await adminRevokeUserFeature(row.userId, "vtt_v2");
			toast.info({
				title: "Mesa V2 retirada",
				description: `${row.email} volta a ver só a mesa atual.`,
				noBlur: true,
				closeTouch: true,
			});
			await loadList();
		} catch (cause) {
			toast.info({
				title: "Não foi possível tirar a Mesa V2",
				description: adminErrorMessage(cause),
				noBlur: true,
				closeTouch: true,
			});
		} finally {
			setRevoking(null);
		}
	};

	return (
		<section
			data-admin-section="feature-users"
			aria-labelledby={`${emailId}-title`}
			className="mt-4 rounded-2xl border border-border bg-card"
		>
			<div className="px-4 pt-4 md:px-6 md:pt-5">
				<h2
					id={`${emailId}-title`}
					className="text-base font-semibold text-foreground"
				>
					Mesa V2 por pessoa
				</h2>
				<p className="mt-1 max-w-2xl text-sm text-muted-foreground">
					Quem está nesta lista vê a Mesa V2 em qualquer mesa de que participe,
					mesmo com a mesa desligada acima. Informe o e-mail exato de uma conta
					confirmada.
				</p>
				<form onSubmit={handleGrant} noValidate className="mt-4">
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

			<div className="mt-4 border-t border-border px-4 py-4 md:px-6">
				{list.status === "loading" ? (
					<output
						className="flex flex-col gap-3"
						data-feature-list-loading=""
						aria-label="Carregando pessoas liberadas"
					>
						{[0, 1].map((i) => (
							<div
								key={i}
								className="h-[60px] rounded-xl border border-border bg-muted"
							/>
						))}
					</output>
				) : null}

				{list.status === "error" ? (
					<div
						className="flex flex-col items-start gap-3"
						data-feature-list-error=""
						role="alert"
					>
						<p className="text-sm text-foreground">
							{list.permission
								? "Sua sessão não tem mais permissão para gerenciar a Mesa V2."
								: "Não foi possível carregar as pessoas liberadas."}
						</p>
						<p className="text-sm text-muted-foreground">{list.message}</p>
						<button
							type="button"
							onClick={retry}
							data-feature-retry=""
							className={cn(secondaryButton, focusRing)}
						>
							Recarregar pessoas
						</button>
					</div>
				) : null}

				{list.status === "ready" && list.rows.length === 0 ? (
					<div
						className="flex flex-col items-center gap-2 py-4 text-center"
						data-feature-list-empty=""
					>
						<div className="flex size-10 items-center justify-center rounded-lg border border-border bg-muted">
							<Users
								className="size-5 text-muted-foreground"
								strokeWidth={1.5}
							/>
						</div>
						<p className="text-sm font-medium text-foreground">
							Ninguém com a Mesa V2 liberada individualmente
						</p>
					</div>
				) : null}

				{list.status === "ready" && list.rows.length > 0 ? (
					<ul className="flex flex-col gap-2" data-feature-users="">
						{list.rows.map((row) => (
							<li
								key={row.userId}
								data-feature-user=""
								className="flex flex-col gap-2 rounded-xl border border-border bg-background/40 p-3 sm:flex-row sm:items-center sm:justify-between"
							>
								<div className="min-w-0">
									<p className="font-medium break-all text-foreground">
										{row.email}
									</p>
									{row.grantedByMasked ? (
										<p className="mt-0.5 text-xs text-muted-foreground">
											Liberado por {row.grantedByMasked}
										</p>
									) : null}
								</div>
								<button
									type="button"
									onClick={() => void revoke(row)}
									disabled={revoking !== null}
									aria-busy={revoking === row.userId || undefined}
									aria-label={`Tirar a Mesa V2 de ${row.email}`}
									className={cn(secondaryButton, focusRing, "shrink-0")}
								>
									{revoking === row.userId ? "Tirando..." : "Tirar acesso"}
								</button>
							</li>
						))}
					</ul>
				) : null}
			</div>
		</section>
	);
}
