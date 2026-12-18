import { useId, useRef, useState } from "react";
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	SelectContent,
	SelectItem,
	SelectRoot,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { memberLabel } from "@/lib/account/person-name";
import type { Campaign, CampaignMember } from "@/lib/store/types";
import { setSecondGM, useSecondGM } from "@/lib/vtt/second-gm";

const ONLY_OWNER = "only-owner";

interface SecondGMSettingProps {
	campaign: Pick<Campaign, "id" | "name" | "ownerId">;
	members: readonly Pick<
		CampaignMember,
		"userId" | "name" | "email" | "role"
	>[];
}

export function VTTSecondGMSetting({
	campaign,
	members,
}: SecondGMSettingProps) {
	const { ready, userId, error, refresh } = useSecondGM(campaign.id);
	if (!ready || error) return null;
	return (
		<SecondGMControl
			campaign={campaign}
			members={members}
			userId={userId}
			refresh={refresh}
		/>
	);
}

export function SecondGMControl({
	campaign,
	members,
	userId,
	refresh,
}: SecondGMSettingProps & { userId: string | null; refresh: () => void }) {
	const editors = members.filter(
		(member) => member.role === "editor" && member.userId !== campaign.ownerId,
	);
	const current = editors.find((member) => member.userId === userId);
	if (!editors.length || (userId && !current)) return null;

	return (
		<SecondGMSelect
			key={userId ?? ONLY_OWNER}
			campaign={campaign}
			members={editors}
			current={current}
			refresh={refresh}
		/>
	);
}

function SecondGMSelect({
	campaign,
	members,
	current,
	refresh,
}: SecondGMSettingProps & {
	current?: SecondGMSettingProps["members"][number];
	refresh: () => void;
}) {
	const field = useId();
	const help = useId();
	const toast = useToast();
	const trigger = useRef<HTMLButtonElement>(null);
	const [choice, setChoice] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);
	const [failed, setFailed] = useState(false);
	const selected = current?.userId ?? ONLY_OWNER;
	const next = members.find((member) => member.userId === choice);
	const revoke = choice === ONLY_OWNER && !!current;
	const confirm = revoke
		? "Revogar acesso"
		: current
			? "Trocar segundo mestre"
			: "Ativar acesso";

	async function save() {
		if (saving || (!revoke && !next) || choice === selected) return;
		setSaving(true);
		setFailed(false);
		try {
			await setSecondGM(campaign.id, next?.userId ?? null);
			setChoice(null);
			refresh();
			toast.success({
				title: revoke
					? "Acesso de segundo mestre revogado"
					: "Segundo mestre do VTT atualizado",
				description: campaign.name,
			});
		} catch {
			setFailed(true);
		} finally {
			setSaving(false);
		}
	}

	return (
		<div className="min-w-0 space-y-2 rounded-xl border border-border/70 bg-card/70 p-3.5 backdrop-blur-md">
			<label
				htmlFor={field}
				className="block text-xs font-bold text-foreground"
			>
				Segundo mestre do VTT
			</label>
			<SelectRoot
				value={selected}
				onValueChange={(value) => {
					if (value && value !== selected) {
						setFailed(false);
						setChoice(value);
					}
				}}
				disabled={saving}
			>
				<SelectTrigger ref={trigger} id={field} aria-describedby={help}>
					<SelectValue>
						{() => (current ? memberLabel(current) : "Somente eu")}
					</SelectValue>
				</SelectTrigger>
				<SelectContent>
					<SelectItem value={ONLY_OWNER}>Somente eu</SelectItem>
					{members.map((member) => (
						<SelectItem key={member.userId} value={member.userId}>
							{memberLabel(member)}
						</SelectItem>
					))}
				</SelectContent>
			</SelectRoot>
			<p id={help} className="text-xs leading-relaxed text-muted-foreground">
				O co-mestre escolhido pode conduzir cenas, controlar a névoa e ver a
				camada secreta apenas nesta campanha.
			</p>
			<AlertDialog
				open={!!next || revoke}
				onOpenChange={(open) => {
					if (!open && !saving) setChoice(null);
				}}
			>
				<AlertDialogContent
					finalFocus={trigger}
					className="max-h-[90dvh] overflow-y-auto [overflow-wrap:anywhere]"
				>
					<AlertDialogHeader>
						<AlertDialogTitle>{confirm}?</AlertDialogTitle>
						<AlertDialogDescription className="leading-relaxed">
							{next && (
								<>
									<strong className="text-foreground">
										{memberLabel(next)}
									</strong>{" "}
									poderá conduzir as cenas, controlar a névoa e ver a camada
									secreta de <strong>{campaign.name}</strong>.{" "}
								</>
							)}
							{current && (
								<>
									<strong className="text-foreground">
										{memberLabel(current)}
									</strong>{" "}
									volta a ter apenas o acesso de co-mestre
									{revoke && (
										<>
											{" "}
											em <strong>{campaign.name}</strong>
										</>
									)}
									.{" "}
								</>
							)}
							Você continua titular da campanha.
						</AlertDialogDescription>
					</AlertDialogHeader>
					{failed && (
						<p role="alert" className="text-sm text-destructive">
							Não foi possível atualizar o acesso. Confira os participantes e
							tente de novo.
						</p>
					)}
					<AlertDialogFooter>
						<AlertDialogCancel disabled={saving}>Cancelar</AlertDialogCancel>
						<Button
							type="button"
							size="touch"
							variant={revoke ? "destructive" : "default"}
							loading={saving}
							loadingText="Salvando…"
							onClick={save}
						>
							{confirm}
						</Button>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
