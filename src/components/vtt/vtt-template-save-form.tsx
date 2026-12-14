import { useId, useRef, useState } from "react";
import { SAVING_THROWS_LIST } from "@/components/character-sheet/fields/skills-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	SelectContent,
	SelectItem,
	SelectRoot,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { getSupabase } from "@/lib/supabase";
import type { AreaFootprint } from "@/lib/vtt/area-impact";
import type { VTTToken } from "@/lib/vtt/types";

export function VTTTemplateSaveForm({
	sceneId,
	title,
	tokens,
	footprint,
	onRefresh,
}: {
	sceneId: string;
	title: string;
	tokens: readonly VTTToken[];
	footprint?: AreaFootprint;
	onRefresh: () => Promise<void>;
}) {
	const [ability, setAbility] =
		useState<(typeof SAVING_THROWS_LIST)[number]["key"]>("dexterity");
	const [dcDraft, setDcDraft] = useState("");
	const [reviewedTargets, setReviewedTargets] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);
	const [message, setMessage] = useState<{ ok: boolean; text: string }>();
	const flight = useRef<{ key: string; id: string } | null>(null);
	const pending = useRef(false);
	const dcId = useId();
	const abilityId = useId();
	const dc = Number(dcDraft);
	const validDc = Number.isInteger(dc) && dc > 0 && dc <= 2147483647;
	const validTokens = tokens.length > 0 && tokens.length <= 50;

	const ids = tokens.map(({ id }) => id).sort();
	const targetKey = JSON.stringify(ids);
	const targetsChanged =
		reviewedTargets !== null && reviewedTargets !== targetKey;

	function startReview() {
		setMessage(undefined);
		setReviewedTargets((previous) => previous ?? targetKey);
	}

	async function send() {
		if (pending.current || targetsChanged || !validTokens || !validDc) return;
		const client = getSupabase();
		if (!client) return;
		const key = JSON.stringify([sceneId, ability, dc, title, ids, footprint]);
		const id =
			flight.current?.key === key ? flight.current.id : crypto.randomUUID();
		flight.current = { key, id };
		pending.current = true;
		setSubmitting(true);
		setMessage(undefined);
		try {
			const args = {
				p_scene_id: sceneId,
				p_batch_id: id,
				p_ids: ids,
				p_ability: ability,
				p_dc: dc,
				p_label: title.slice(0, 80),
			};
			let { error } = await client.rpc("request_vtt_saves", {
				...args,
				...(footprint && { p_footprint: footprint }),
			});
			if (footprint && error?.code === "PGRST202")
				({ error } = await client.rpc("request_vtt_saves", args));
			if (error) {
				setMessage({
					ok: false,
					text:
						error.code === "42501"
							? "Publique a cena para pedir salvaguardas."
							: "Não foi possível confirmar o pedido. Tente novamente.",
				});
				return;
			}
			flight.current = null;
			setMessage({
				ok: true,
				text: "Pedido enviado. Acompanhe o resultado em Salvaguardas da cena.",
			});
			void onRefresh().catch(() => {});
		} catch {
			setMessage({
				ok: false,
				text: "Não foi possível confirmar o pedido. Tente novamente.",
			});
		} finally {
			pending.current = false;
			setSubmitting(false);
		}
	}

	if (!tokens.length) return null;

	return (
		<details className="mt-1 border-t border-border/70 px-1">
			<summary className="flex min-h-[44px] cursor-pointer select-none items-center text-xs font-medium focus-visible:ring-2 focus-visible:ring-primary">
				Pedir salvaguardas
			</summary>
			<form
				className="space-y-2"
				onSubmit={(event) => {
					event.preventDefault();
					void send();
				}}
			>
				<div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-2">
					<div className="grid min-w-0 gap-1">
						<span className="text-xs" id={abilityId}>
							Atributo
						</span>
						<SelectRoot
							value={ability}
							items={SAVING_THROWS_LIST.map(({ key, label }) => ({
								value: key,
								label,
							}))}
							onValueChange={(next) => {
								if (next) {
									startReview();
									setAbility(next);
								}
							}}
						>
							<SelectTrigger
								className="min-h-[44px] w-full"
								aria-labelledby={abilityId}
							>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{SAVING_THROWS_LIST.map(({ key, label }) => (
									<SelectItem value={key} key={key}>
										{label}
									</SelectItem>
								))}
							</SelectContent>
						</SelectRoot>
					</div>
					<label className="grid gap-1 text-xs" htmlFor={dcId}>
						CD
						<Input
							id={dcId}
							className="min-h-[44px] text-[16px]"
							inputMode="numeric"
							value={dcDraft}
							required
							onChange={(event) => {
								startReview();
								setDcDraft(event.target.value.replace(/\D/g, ""));
							}}
						/>
					</label>
				</div>
				{targetsChanged && !submitting && (
					<div className="space-y-1">
						<p role="alert" className="text-xs text-foreground">
							Os alvos mudaram. Confira a lista antes de pedir o teste.
						</p>
						<Button
							type="button"
							variant="secondary"
							size="touch"
							className="tabular-nums"
							onClick={() => {
								setReviewedTargets(targetKey);
								setMessage(undefined);
							}}
						>
							Confirmar {tokens.length} {tokens.length === 1 ? "alvo" : "alvos"}
						</Button>
					</div>
				)}
				<Button
					type="submit"
					size="touch"
					variant="secondary"
					disabled={targetsChanged || !validTokens || !validDc || submitting}
				>
					{submitting ? "Enviando…" : "Pedir teste"}
				</Button>
				{tokens.length > 50 && (
					<p className="text-xs text-muted-foreground">
						A área deve ter até 50 miniaturas.
					</p>
				)}
				{message && !targetsChanged && (
					<p
						role={message.ok ? "status" : "alert"}
						className="text-xs text-muted-foreground"
					>
						{message.text}
					</p>
				)}
			</form>
		</details>
	);
}
