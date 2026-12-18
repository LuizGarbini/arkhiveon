import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, Mail, Ticket } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { campaignIdFromInvite } from "@/lib/invite-link";
import { useRPGStore } from "@/lib/store";
import type { Invite } from "@/lib/store/types";

/**
 * Entrada de quem foi convidado: aceita os convites por e-mail que já chegaram
 * ou leva o link colado para `/join/$campaignId`, a rota que já faz a entrada.
 */
export function OnboardingInvite({ disabled }: { disabled?: boolean }) {
	const navigate = useNavigate();
	const inputId = useId();
	const errorId = useId();
	const pendingInvites = useRPGStore((s) => s.pendingInvites);
	const acceptInvite = useRPGStore((s) => s.acceptInvite);
	const [open, setOpen] = useState(false);
	const [link, setLink] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [acceptingId, setAcceptingId] = useState<string | null>(null);
	const busy = disabled || acceptingId !== null;

	async function accept(invite: Invite) {
		if (busy) return;
		setError(null);
		setAcceptingId(invite.id);
		try {
			// Com a primeira campanha na conta, a raiz leva ao painel.
			await acceptInvite(invite.id);
		} catch {
			setError("Não foi possível aceitar o convite. Tente de novo.");
		} finally {
			setAcceptingId(null);
		}
	}

	function handleSubmit(event: FormEvent) {
		event.preventDefault();
		if (busy) return;
		const campaignId = campaignIdFromInvite(link);
		if (!campaignId) {
			setError(
				"Este texto não é um convite. Copie o link inteiro que o mestre enviou.",
			);
			return;
		}
		void navigate({ to: "/join/$campaignId", params: { campaignId } });
	}

	return (
		<section
			aria-label="Entrar com convite"
			className="rounded-3xl border border-white/10 bg-black/35 p-5 backdrop-blur-md sm:px-8 sm:py-6"
		>
			<h2 className="text-base font-bold">Foi convidado para uma mesa?</h2>
			<p className="mt-1 text-sm leading-relaxed text-white/65">
				Entre direto como convidado. Você não precisa criar um Mundo.
			</p>

			{pendingInvites.length > 0 && (
				<ul className="mt-4 space-y-3">
					{pendingInvites.map((invite) => (
						<li
							key={invite.id}
							className="flex flex-wrap items-center justify-between gap-3"
						>
							<span className="flex min-w-0 items-center gap-2 text-sm">
								<Mail aria-hidden className="size-4 shrink-0 text-primary" />
								<span className="min-w-0 [overflow-wrap:anywhere]">
									<strong>{invite.campaignName ?? "Mesa de RPG"}</strong>
									<span className="text-white/65">
										{" "}
										como {invite.role === "editor" ? "co-mestre" : "jogador"}
									</span>
								</span>
							</span>
							<Button
								type="button"
								size="touch"
								disabled={busy}
								loading={acceptingId === invite.id}
								loadingText="Entrando..."
								onClick={() => void accept(invite)}
							>
								Aceitar convite
							</Button>
						</li>
					))}
				</ul>
			)}

			{open ? (
				<form onSubmit={handleSubmit} noValidate className="mt-4">
					<label htmlFor={inputId} className="text-sm font-semibold">
						Link do convite
					</label>
					<div className="mt-1.5 flex flex-col gap-3 sm:flex-row">
						<Input
							id={inputId}
							autoFocus
							inputMode="url"
							autoComplete="off"
							placeholder="Cole aqui o link que o mestre enviou"
							value={link}
							onChange={(event) => {
								setLink(event.target.value);
								setError(null);
							}}
							disabled={busy}
							aria-invalid={Boolean(error)}
							aria-describedby={error ? errorId : undefined}
							className="h-[44px] min-h-[44px] min-w-0 flex-1 max-sm:flex-none border-white/15 bg-white/5 text-base text-white placeholder:text-white/45"
						/>
						<Button
							type="submit"
							size="touch"
							disabled={busy || !link.trim()}
							className="gap-2"
						>
							Entrar na mesa
							<ArrowRight className="h-4 w-4" />
						</Button>
					</div>
				</form>
			) : (
				<Button
					type="button"
					variant="outline"
					disabled={busy}
					onClick={() => setOpen(true)}
					className="mt-4 min-h-[44px] w-full gap-2"
				>
					<Ticket className="h-4 w-4" />
					Entrar com link de convite
				</Button>
			)}
			{error && (
				<p
					id={errorId}
					role="alert"
					className="mt-3 text-sm font-medium text-rose-300"
				>
					{error}
				</p>
			)}
		</section>
	);
}
