import { createFileRoute } from "@tanstack/react-router";
import { ShieldCheck, Users } from "lucide-react";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { AdminShell } from "@/components/admin/admin-shell";
import { useAdminCapabilities } from "@/lib/admin/use-admin-capabilities";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/admin")({
	component: AdminPage,
});

function AdminPage() {
	const { session } = useAuth();
	const { isSuperAdmin, isPlatformAdmin, isLoading, error, refresh } =
		useAdminCapabilities();

	if (isLoading) {
		return (
			<div
				className="flex min-h-dvh items-center justify-center bg-background text-[13px] text-muted-foreground"
				data-admin-loading=""
			>
				Verificando acesso...
			</div>
		);
	}

	if (error) {
		return (
			<AdminAccessDenied
				title="Não foi possível verificar seu acesso"
				description={error}
				onRetry={refresh}
			/>
		);
	}

	// Gate de UI (CA6). A autorização real continua no banco (SA-1).
	if (!isPlatformAdmin) {
		return <AdminAccessDenied />;
	}

	return (
		<AdminShell isSuperAdmin={isSuperAdmin} email={session?.user.email ?? null}>
			{isSuperAdmin ? <SuperAdminAdminsSection /> : <DelegatedAdminOverview />}
		</AdminShell>
	);
}

/** Estrutura da seção Administradores; lista e formulário chegam na SA-4. */
function SuperAdminAdminsSection() {
	return (
		<div className="mx-auto w-full max-w-[1120px] px-4 py-6 md:px-8 md:py-8">
			<p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">
				Acesso exclusivo Super-Admin
			</p>
			<div className="mt-2 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
				<div className="min-w-0">
					<h1 className="font-display text-2xl leading-tight font-bold tracking-[0.02em] text-foreground uppercase md:text-[28px]">
						Administradores da plataforma
					</h1>
					<p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
						Conceda ou revogue o papel de admin por e-mail cadastrado. Admins
						delegados gerenciam pilotos de IA/Biblioteca e planos.
					</p>
				</div>
			</div>

			<section
				data-admin-section="admins"
				className="mt-6 rounded-2xl border border-border bg-card p-5 md:p-6"
			>
				<div className="flex items-start gap-3">
					<div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted">
						<Users className="size-5 text-primary" strokeWidth={1.5} />
					</div>
					<div className="min-w-0">
						<h2 className="text-base font-semibold text-foreground">
							Administradores ativos
						</h2>
						<p className="mt-1 text-sm leading-relaxed text-muted-foreground">
							A lista de administradores e o formulário de concessão chegam na
							próxima etapa.
						</p>
					</div>
				</div>
			</section>
		</div>
	);
}

/** Admin delegado: Pilotos e Planos ficam ocultos até SA-5/SA-6. */
function DelegatedAdminOverview() {
	return (
		<div className="mx-auto w-full max-w-[1120px] px-4 py-6 md:px-8 md:py-8">
			<p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">
				Admin da plataforma
			</p>
			<h1 className="font-display mt-2 text-2xl leading-tight font-bold tracking-[0.02em] text-foreground uppercase md:text-[28px]">
				Console Admin
			</h1>
			<section
				data-admin-section="overview"
				className="mt-6 rounded-2xl border border-border bg-card p-5 md:p-6"
			>
				<div className="flex items-start gap-3">
					<div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted">
						<ShieldCheck className="size-5 text-primary" strokeWidth={1.5} />
					</div>
					<div className="min-w-0">
						<h2 className="text-base font-semibold text-foreground">
							Pilotos e Planos chegam nas próximas etapas
						</h2>
						<p className="mt-1 text-sm leading-relaxed text-muted-foreground">
							Seu acesso de admin está ativo. Os módulos de Pilotos de IA e
							Biblioteca e de Planos de usuários serão liberados aqui em breve.
						</p>
					</div>
				</div>
			</section>
		</div>
	);
}
