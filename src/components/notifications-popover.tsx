import { Bell, CheckCircle2, Info, Mail, Sparkles } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { useToast } from "@/components/ui/toast";
import { useRPGStore } from "@/lib/store";
import type { Invite } from "@/lib/store/types";
import { cn, formatRelativeTime } from "@/lib/utils";

export function NotificationsPopover() {
	const notifications = useRPGStore((state) => state.notifications);
	const pendingInvites = useRPGStore((state) => state.pendingInvites);
	const markAllNotificationsAsRead = useRPGStore(
		(state) => state.markAllNotificationsAsRead,
	);
	const clearNotifications = useRPGStore((state) => state.clearNotifications);
	const loadInvites = useRPGStore((state) => state.loadInvites);
	const acceptInvite = useRPGStore((state) => state.acceptInvite);
	const declineInvite = useRPGStore((state) => state.declineInvite);
	const toast = useToast();
	const [response, setResponse] = useState<{
		id: string;
		accept: boolean;
	} | null>(null);
	const pendingCount = pendingInvites.length;
	const badgeCount =
		notifications.filter((notification) => !notification.read).length +
		pendingCount;

	async function respond(invite: Invite, accept: boolean) {
		if (response) return;
		setResponse({ id: invite.id, accept });
		try {
			await (accept ? acceptInvite(invite.id) : declineInvite(invite.id));
			const campaignName = invite.campaignName ?? "Mesa de RPG";
			if (accept)
				toast.success({ title: "Convite aceito", description: campaignName });
			else toast.info({ title: "Convite recusado", description: campaignName });
		} catch (error) {
			toast.error({
				title: accept
					? "Não foi possível aceitar o convite"
					: "Não foi possível recusar o convite",
				description:
					error instanceof Error ? error.message : "Tente novamente.",
			});
		} finally {
			setResponse(null);
		}
	}

	return (
		<Popover
			onOpenChange={(open) => {
				if (open) void loadInvites();
			}}
		>
			<PopoverTrigger
				className={cn(
					buttonVariants({ variant: "ghost", size: "icon" }),
					"relative size-[44px] rounded-xl text-muted-foreground hover:bg-muted/60 hover:text-foreground",
				)}
				aria-label={
					pendingCount
						? `Abrir notificações (${pendingCount} ${pendingCount === 1 ? "convite pendente" : "convites pendentes"})`
						: "Abrir notificações"
				}
			>
				<Bell aria-hidden className="size-4" />
				{badgeCount > 0 && (
					<span
						aria-hidden
						className="absolute end-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold tabular-nums text-primary-foreground"
					>
						{badgeCount}
					</span>
				)}
			</PopoverTrigger>
			<PopoverContent
				aria-label="Notificações"
				className="w-[min(22rem,calc(100vw-1.5rem))] gap-0 overflow-hidden p-0"
				align="end"
			>
				<div className="flex flex-wrap items-center justify-between gap-x-3 border-b border-border/50 px-4 py-2.5">
					<h2 className="text-sm font-semibold text-foreground">
						Notificações
					</h2>
					{notifications.length > 0 && (
						<div className="flex items-center gap-3">
							<button
								type="button"
								onClick={markAllNotificationsAsRead}
								className="min-h-[44px] rounded text-xs font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring"
							>
								Marcar lidas
							</button>
							<button
								type="button"
								onClick={clearNotifications}
								className="min-h-[44px] rounded text-xs font-medium text-muted-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
							>
								Limpar
							</button>
						</div>
					)}
				</div>
				<div className="min-h-0 max-h-[min(26rem,60dvh)] overflow-y-auto overscroll-contain">
					{pendingCount > 0 && (
						<section
							aria-label="Convites pendentes"
							className="border-b border-border/50 p-3"
						>
							<h3 className="px-1 text-xs font-semibold text-muted-foreground">
								Convites pendentes
							</h3>
							<ul className="mt-2 space-y-2">
								{pendingInvites.map((invite) => (
									<li
										key={invite.id}
										className="rounded-lg border border-border/70 bg-card p-3"
									>
										<div className="flex items-start gap-2.5">
											<Mail
												aria-hidden
												className="mt-0.5 size-4 shrink-0 text-primary"
											/>
											<div className="min-w-0">
												<p className="wrap-anywhere text-sm font-semibold text-foreground">
													{invite.campaignName ?? "Mesa de RPG"}
												</p>
												<p className="text-xs text-muted-foreground">
													{invite.role === "editor" ? "Co-Mestre" : "Jogador"}
												</p>
											</div>
										</div>
										<div className="mt-2 flex flex-wrap justify-end gap-2">
											<Button
												type="button"
												variant="ghost"
												size="sm"
												disabled={response !== null}
												loading={response?.id === invite.id && !response.accept}
												loadingText="Recusando…"
												className="min-h-[44px]"
												onClick={() => void respond(invite, false)}
											>
												Recusar
											</Button>
											<Button
												type="button"
												size="sm"
												disabled={response !== null}
												loading={response?.id === invite.id && response.accept}
												loadingText="Aceitando…"
												className="min-h-[44px]"
												onClick={() => void respond(invite, true)}
											>
												Aceitar convite
											</Button>
										</div>
									</li>
								))}
							</ul>
						</section>
					)}
					{notifications.length === 0 && pendingCount === 0 && (
						<p className="px-4 py-8 text-center text-sm text-muted-foreground">
							Você não tem novas notificações
						</p>
					)}
					{notifications.map((notification) => (
						<NotificationItem
							key={notification.id}
							icon={
								notification.variant === "success" ? (
									<CheckCircle2 className="size-3 text-emerald-400" />
								) : notification.title.startsWith("Novo") ? (
									<Sparkles className="size-3 text-primary" />
								) : (
									<Info className="size-3 text-primary" />
								)
							}
							time={formatRelativeTime(notification.createdAt)}
							title={notification.title}
							description={notification.description ?? ""}
							read={notification.read}
						/>
					))}
				</div>
			</PopoverContent>
		</Popover>
	);
}

function NotificationItem({
	icon,
	time,
	title,
	description,
	read,
}: {
	icon: ReactNode;
	time: string;
	title: string;
	description: string;
	read: boolean;
}) {
	return (
		<div
			className={cn(
				"flex gap-3 border-b border-border/40 p-3 transition-colors duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-muted/30",
				!read && "bg-primary/5",
			)}
		>
			<div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-background/50 ring-1 ring-border/60">
				{icon}
			</div>
			<div className="flex flex-1 flex-col gap-0.5">
				<div className="flex items-center justify-between gap-2">
					<span
						className={cn(
							"text-[11px] font-bold truncate",
							read
								? "text-foreground/80 font-semibold"
								: "text-foreground font-extrabold",
						)}
					>
						{title}
					</span>
					<span className="text-[9px] text-muted-foreground whitespace-nowrap">
						{time}
					</span>
				</div>
				<p className="text-[11px] leading-relaxed text-muted-foreground">
					{description}
				</p>
			</div>
		</div>
	);
}
