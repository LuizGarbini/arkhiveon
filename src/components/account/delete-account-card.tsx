import { Trash2 } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DELETE_ACCOUNT_WORD } from "@/lib/account/delete-account";

interface DeleteAccountCardProps {
	email: string | null;
	/** Campanhas em que a pessoa é a mestre: somem para todo mundo. */
	ownedCampaigns: string[];
	isPro: boolean;
	onDelete: () => Promise<void>;
}

const SHOWN_CAMPAIGNS = 3;

function campaignList(names: string[]): string {
	const shown = names.slice(0, SHOWN_CAMPAIGNS).join(", ");
	const rest = names.length - SHOWN_CAMPAIGNS;
	return rest > 0 ? `${shown} e mais ${rest}` : shown;
}

export function DeleteAccountCard({
	email,
	ownedCampaigns,
	isPro,
	onDelete,
}: DeleteAccountCardProps) {
	const [open, setOpen] = useState(false);
	const [typed, setTyped] = useState("");
	const [deleting, setDeleting] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const headingId = useId();
	const inputId = useId();
	const errorId = useId();
	const confirmed = typed.trim().toUpperCase() === DELETE_ACCOUNT_WORD;

	function changeOpen(next: boolean) {
		// Com a exclusão em andamento, fechar daria a impressão de ter cancelado.
		if (deleting) return;
		setOpen(next);
		setTyped("");
		setError(null);
	}

	async function submit(event: FormEvent) {
		event.preventDefault();
		if (!confirmed || deleting) return;
		setDeleting(true);
		setError(null);
		try {
			await onDelete();
		} catch (reason) {
			setError(
				reason instanceof Error
					? reason.message
					: "Não foi possível excluir a conta agora.",
			);
			setDeleting(false);
		}
	}

	return (
		<section
			aria-labelledby={headingId}
			className="rounded-2xl border border-border/70 bg-card/80 p-5 shadow-sm shadow-black/5"
		>
			<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div className="max-w-2xl">
					<h2
						id={headingId}
						className="font-display text-lg font-bold text-foreground"
					>
						Excluir conta
					</h2>
					<p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
						Apaga o seu acesso, as campanhas que você mestra e tudo o que há
						nelas. Não dá para desfazer.
					</p>
				</div>
				<Button
					type="button"
					variant="destructive"
					className="min-h-[44px] shrink-0 px-4"
					onClick={() => changeOpen(true)}
				>
					<Trash2 className="h-4 w-4" />
					Excluir conta
				</Button>
			</div>

			<Dialog open={open} onOpenChange={changeOpen}>
				<DialogContent
					closeButtonSize="icon-touch"
					className="max-h-[90dvh] overflow-y-auto p-0 sm:max-w-md"
				>
					<form onSubmit={submit} aria-busy={deleting}>
						<DialogHeader className="border-b border-border/70 px-6 pb-4 pt-6">
							<div className="flex items-center gap-3 pr-8">
								<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-destructive/25 bg-destructive/10 text-destructive">
									<Trash2 className="h-5 w-5" />
								</div>
								<div className="min-w-0">
									<DialogTitle className="font-display text-base font-bold text-foreground">
										Excluir a conta para sempre?
									</DialogTitle>
									{email ? (
										<p className="truncate text-[13px] text-muted-foreground">
											{email}
										</p>
									) : null}
								</div>
							</div>
						</DialogHeader>

						<div className="space-y-5 px-6 py-5">
							<DialogDescription className="text-[13px] leading-relaxed text-muted-foreground">
								Não existe cópia para recuperar depois. Para guardar uma
								campanha, exporte antes em Editar campanha.
							</DialogDescription>
							<ul className="list-disc space-y-2 pl-4 text-[13px] leading-relaxed text-foreground marker:text-muted-foreground">
								{ownedCampaigns.length > 0 ? (
									<li>
										{ownedCampaigns.length === 1
											? "A campanha que você mestra some para todos os jogadores: "
											: `As ${ownedCampaigns.length} campanhas que você mestra somem para todos os jogadores: `}
										<span className="font-semibold">
											{campaignList(ownedCampaigns)}
										</span>
										. Se alguém for continuar, use Transferir mestre antes.
									</li>
								) : null}
								<li>
									O que você criou nas campanhas de outras pessoas, como a sua
									ficha, fica com o mestre delas, sem o seu nome.
								</li>
								{isPro ? (
									<li>
										O plano Pro é cancelado na hora, sem novas cobranças e sem
										devolver o período já pago.
									</li>
								) : null}
							</ul>

							<div className="space-y-2">
								<label
									htmlFor={inputId}
									className="block text-[13px] font-semibold text-foreground"
								>
									Digite {DELETE_ACCOUNT_WORD} para confirmar
								</label>
								<Input
									id={inputId}
									value={typed}
									onChange={(event) => setTyped(event.target.value)}
									disabled={deleting}
									autoComplete="off"
									autoCapitalize="characters"
									spellCheck={false}
									aria-invalid={error ? true : undefined}
									aria-describedby={error ? errorId : undefined}
									className="h-11 min-h-[44px]"
								/>
								{error ? (
									<p
										id={errorId}
										role="alert"
										className="text-[13px] leading-relaxed text-destructive"
									>
										{error}
									</p>
								) : null}
							</div>
						</div>

						<div className="flex flex-col-reverse gap-2 border-t border-border/70 bg-card-elevated/40 px-6 py-4 sm:flex-row sm:justify-end">
							<Button
								type="button"
								variant="ghost"
								className="min-h-[44px] px-4"
								disabled={deleting}
								onClick={() => changeOpen(false)}
							>
								Cancelar
							</Button>
							<Button
								type="submit"
								variant="destructive"
								className="min-h-[44px] px-4"
								disabled={!confirmed}
								loading={deleting}
								loadingText="Excluindo..."
							>
								Excluir para sempre
							</Button>
						</div>
					</form>
				</DialogContent>
			</Dialog>
		</section>
	);
}
