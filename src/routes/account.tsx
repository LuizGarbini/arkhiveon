import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BookOpen, Mail, ShieldCheck, User, WandSparkles } from "lucide-react";
import { useMemo } from "react";
import { DeleteAccountCard } from "@/components/account/delete-account-card";
import { TablePhotoCard } from "@/components/account/table-photo-card";
import { PageHeader } from "@/components/page-header";
import { useToast } from "@/components/ui/toast";
import { requestAccountDeletion } from "@/lib/account/delete-account";
import { personName } from "@/lib/account/person-name";
import {
	persistTablePhoto,
	tablePresenceName,
	uploadTablePhoto,
} from "@/lib/account/table-photo";
import { useAuth } from "@/lib/auth";
import { imageStorage } from "@/lib/image-storage";
import { useRPGStore } from "@/lib/store";
import { getSupabase } from "@/lib/supabase";
import { pickCursorColor } from "@/lib/vtt/cursor-color";
import { readChosenCursorColor } from "@/lib/vtt/cursor-prefs";

export const Route = createFileRoute("/account")({
	component: AccountPage,
});

export function AccountPage() {
	const { user, session, plan, signOut } = useAuth();
	const navigate = useNavigate();
	const toast = useToast();
	const characters = useRPGStore((state) => state.characters.length);
	const npcs = useRPGStore((state) => state.npcs.length);
	const sessions = useRPGStore((state) => state.sessions.length);
	const lores = useRPGStore((state) => state.lores.length);
	const campaigns = useRPGStore((state) => state.campaigns);
	const clearLocalData = useRPGStore((state) => state.clearLocalData);
	const userId = user?.id;
	const ownedCampaigns = useMemo(
		() =>
			campaigns
				.filter((campaign) => campaign.ownerId === userId)
				.map((campaign) => campaign.name),
		[campaigns, userId],
	);
	const userName = personName(user) ?? "Aventureiro";
	const userEmail = user?.email || "Sem e-mail cadastrado";
	const presenceName = tablePresenceName(user);
	const cursorColor = user?.id
		? (readChosenCursorColor(user.id) ?? pickCursorColor(user.id))
		: pickCursorColor("conta");
	const createdAt = user?.created_at
		? new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" }).format(
				new Date(user.created_at),
			)
		: "Conta local";
	const lastSignIn = user?.last_sign_in_at
		? new Intl.DateTimeFormat("pt-BR", {
				dateStyle: "medium",
				timeStyle: "short",
			}).format(new Date(user.last_sign_in_at))
		: "Sem registro recente";

	async function handleDeleteAccount() {
		await requestAccountDeletion();
		// A conta já não existe: um aviso de erro ao sair só confundiria.
		await signOut().catch(() => null);
		clearLocalData();
		toast.success({
			title: "Conta excluída",
			description: "Seus dados foram apagados do Arkhiveon.",
		});
		await navigate({ to: "/auth", search: { mode: "login" }, replace: true });
	}

	return (
		<div className="w-full">
			<PageHeader
				title={userName}
				description="Seu perfil de aventureiro, sessão atual e um resumo do arquivo conectado nesta campanha"
				Icon={User}
				iconColor="text-primary"
				eyebrow="Minha Conta"
			/>

			<div className="px-6 pb-10 sm:px-8">
				<div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
					<TablePhotoCard
						name={presenceName}
						metadata={user?.user_metadata}
						color={cursorColor}
						onSave={(mode, url) => persistTablePhoto(getSupabase(), mode, url)}
						onUpload={(file) => uploadTablePhoto(file, imageStorage)}
					/>
					<div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
						<section className="rounded-2xl border border-border/70 bg-card/80 p-5 shadow-sm shadow-black/5">
							<div className="flex items-center gap-4">
								<div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
									<User className="h-7 w-7" />
								</div>
								<div className="min-w-0">
									<p className="font-display truncate text-xl font-bold text-foreground">
										{userName}
									</p>
									<p className="mt-1 flex items-center gap-1.5 truncate text-[13px] text-muted-foreground">
										<Mail className="h-3.5 w-3.5" />
										{userEmail}
									</p>
								</div>
							</div>

							<div className="mt-5 grid gap-3">
								<InfoRow label="Conta criada" value={createdAt} />
								<InfoRow label="Último acesso" value={lastSignIn} />
								<InfoRow
									label="Sessão"
									value={session ? "Autenticada com Supabase" : "Modo local"}
								/>
							</div>
						</section>

						<section className="rounded-2xl border border-border/70 bg-card/80 p-5 shadow-sm shadow-black/5">
							<div className="flex items-center justify-between gap-4">
								<div>
									<p className="text-[10px] font-bold uppercase tracking-[0.22em] text-primary">
										Resumo
									</p>
									<h2 className="font-display mt-1 text-xl font-bold text-foreground">
										Seu arquivo em números
									</h2>
								</div>
								<WandSparkles className="h-5 w-5 text-primary" />
							</div>

							<div className="mt-5 grid gap-3 sm:grid-cols-2">
								<Metric label="Fichas de personagens" value={characters} />
								<Metric label="NPCs" value={npcs} />
								<Metric label="Sessões" value={sessions} />
								<Metric label="Registros de lore" value={lores} />
							</div>
						</section>
					</div>

					<section className="rounded-2xl border border-border/70 bg-card/80 p-5 shadow-sm shadow-black/5">
						<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
							<div>
								<p className="text-[10px] font-bold uppercase tracking-[0.22em] text-muted-foreground">
									Segurança
								</p>
								<h2 className="font-display mt-1 text-lg font-bold text-foreground">
									Dados protegidos no seu cofre
								</h2>
								<p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
									Quando o Supabase está conectado, suas criações são
									sincronizadas automaticamente entre sessões.
								</p>
							</div>
							<div className="flex items-center gap-2 rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-[12px] font-bold text-emerald-300">
								<ShieldCheck className="h-4 w-4" />
								Proteção ativa
							</div>
						</div>
					</section>

					{session ? (
						<DeleteAccountCard
							email={user?.email ?? null}
							ownedCampaigns={ownedCampaigns}
							isPro={plan === "pro"}
							onDelete={handleDeleteAccount}
						/>
					) : null}
				</div>
			</div>
		</div>
	);
}

function InfoRow({ label, value }: { label: string; value: string }) {
	return (
		<div className="rounded-2xl border border-border/70 bg-background/45 px-4 py-3">
			<p className="text-[9px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
				{label}
			</p>
			<p className="mt-1 text-[13px] font-semibold text-foreground">{value}</p>
		</div>
	);
}

function Metric({ label, value }: { label: string; value: number }) {
	return (
		<div className="rounded-2xl border border-border/70 bg-background/45 p-4">
			<BookOpen className="h-4 w-4 text-primary" />
			<p className="font-display mt-3 text-2xl font-bold text-foreground">
				{value}
			</p>
			<p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
				{label}
			</p>
		</div>
	);
}
