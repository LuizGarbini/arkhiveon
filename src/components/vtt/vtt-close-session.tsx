import { Link } from "@tanstack/react-router";
import {
	Check,
	Coins,
	Package,
	Plus,
	RotateCcw,
	TrendingUp,
} from "lucide-react";
import { type ReactNode, useId, useMemo, useState } from "react";
import { GroupRecordsNotice } from "@/components/group-records-notice";
import { PartyLootForm } from "@/components/party-loot-form";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { levelReachedByXp } from "@/core/rules/level-up";
import { lootLabel, splitEvenly } from "@/lib/party-loot";
import { useRPGStore } from "@/lib/store";
import type { Character, PartyLootItem } from "@/lib/store/types";
import { cn } from "@/lib/utils";
import {
	type CloseSessionForm,
	rewardsOf,
	useCloseSession,
} from "@/lib/vtt/close-session-store";
import { SPLIT } from "@/lib/vtt/session-draft";

const STEPS = ["História", "Recompensas", "Conferir"] as const;

type StepProps = {
	form: CloseSessionForm;
	patch: (changes: Partial<CloseSessionForm>) => void;
	characters: readonly Character[];
};

function StoryStep({
	form,
	patch,
	characters,
	privateNotes,
}: StepProps & { privateNotes: boolean }) {
	const id = useId();
	return (
		<div className="space-y-5">
			<div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_6rem]">
				<Field>
					<FieldLabel htmlFor={`${id}-1`}>Título</FieldLabel>
					<Input
						id={`${id}-1`}
						className="h-11"
						value={form.title}
						maxLength={160}
						required
						placeholder="A noite no farol"
						onChange={(event) => patch({ title: event.target.value })}
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor={`${id}-2`}>Sessão nº</FieldLabel>
					<Input
						id={`${id}-2`}
						className="h-11 tabular-nums"
						type="number"
						inputMode="numeric"
						min={1}
						value={form.number}
						onChange={(event) => patch({ number: event.target.value })}
					/>
				</Field>
			</div>
			<Field>
				<FieldLabel htmlFor={`${id}-3`}>O que aconteceu</FieldLabel>
				<Textarea
					id={`${id}-3`}
					rows={4}
					value={form.summary}
					placeholder="Conte como se fosse para quem faltou."
					onChange={(event) => patch({ summary: event.target.value })}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${id}-4`}>Onde paramos</FieldLabel>
				<Textarea
					id={`${id}-4`}
					rows={2}
					value={form.cliffhanger}
					placeholder="A última cena, o gancho para a próxima vez."
					onChange={(event) => patch({ cliffhanger: event.target.value })}
				/>
				<FieldDescription>
					O grupo lê isto ao voltar para a mesa.
				</FieldDescription>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${id}-5`}>Acontecimentos</FieldLabel>
				<Textarea
					id={`${id}-5`}
					rows={4}
					value={form.events}
					placeholder="Um por linha."
					onChange={(event) => patch({ events: event.target.value })}
				/>
				<FieldDescription>
					{form.events
						? "Confira o que veio da mesa e apague o que o grupo não deve saber."
						: "Pistas, combates e momentos que valem lembrar."}
				</FieldDescription>
			</Field>
			{characters.length > 0 && (
				<fieldset className="space-y-2">
					<legend className="text-sm font-medium">Quem jogou</legend>
					<div className="flex flex-wrap gap-2">
						{characters.map(({ id, characterName }) => {
							const present = form.attendees.includes(id);
							return (
								<Button
									key={id}
									type="button"
									size="touch"
									variant={present ? "secondary" : "outline"}
									aria-pressed={present}
									className={cn(
										"max-w-full",
										!present && "text-muted-foreground",
									)}
									onClick={() =>
										patch({
											attendees: present
												? form.attendees.filter((other) => other !== id)
												: [...form.attendees, id],
										})
									}
								>
									<Check
										className={cn("size-4 shrink-0", !present && "opacity-0")}
										aria-hidden
									/>
									<span className="truncate">{characterName}</span>
								</Button>
							);
						})}
					</div>
				</fieldset>
			)}
			{privateNotes && (
				<Field>
					<FieldLabel htmlFor={`${id}-9`}>Notas só do mestre</FieldLabel>
					<Textarea
						id={`${id}-9`}
						rows={3}
						value={form.dmNotes ?? ""}
						placeholder="O que preparar para a próxima vez."
						onChange={(event) => patch({ dmNotes: event.target.value })}
					/>
					<FieldDescription>
						Os jogadores não recebem este texto.
					</FieldDescription>
				</Field>
			)}
			<div className="grid grid-cols-2 gap-4">
				<Field>
					<FieldLabel htmlFor={`${id}-6`}>Data</FieldLabel>
					<Input
						id={`${id}-6`}
						className="h-11"
						value={form.date}
						onChange={(event) => patch({ date: event.target.value })}
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor={`${id}-7`}>Duração</FieldLabel>
					<Input
						id={`${id}-7`}
						className="h-11"
						value={form.duration}
						placeholder="3h30"
						onChange={(event) => patch({ duration: event.target.value })}
					/>
				</Field>
			</div>
		</div>
	);
}

function RewardsStep({
	form,
	patch,
	characters,
	loot,
}: StepProps & { loot: readonly PartyLootItem[] }) {
	const id = useId();
	const [adding, setAdding] = useState(false);
	const present = characters.filter(({ id }) => form.attendees.includes(id));
	const absent = characters.filter(({ id }) => !form.attendees.includes(id));
	if (!present.length)
		return (
			<p className="rounded-xl border border-dashed border-border/70 p-5 text-center text-sm text-muted-foreground">
				Marque quem jogou no passo anterior para entregar XP e tesouro.
			</p>
		);
	return (
		<div className="space-y-6">
			<section className="space-y-3">
				<Field>
					<FieldLabel htmlFor={`${id}-8`}>XP para cada um</FieldLabel>
					<Input
						id={`${id}-8`}
						className="h-11 max-w-40 tabular-nums"
						inputMode="numeric"
						value={form.xp}
						placeholder="0"
						onChange={(event) =>
							patch({ xp: event.target.value.replace(/\D/g, "").slice(0, 6) })
						}
					/>
				</Field>
				<ul className="divide-y divide-border/50 rounded-xl border border-border/70">
					{present.map((character) => {
						const value = form.xpBy[character.id] ?? form.xp;
						const total = (Number(character.xp) || 0) + (Number(value) || 0);
						const level = levelReachedByXp(character, total);
						return (
							<li
								key={character.id}
								className="flex items-center gap-3 px-3.5 py-2.5"
							>
								<div className="min-w-0 flex-1">
									<p className="truncate text-sm font-medium">
										{character.characterName}
									</p>
									<p className="text-xs text-muted-foreground tabular-nums">
										Fica com {total.toLocaleString("pt-BR")} XP
									</p>
									{level && (
										<p className="text-xs font-medium text-primary">
											Já alcança o nível {level}
										</p>
									)}
								</div>
								<Input
									aria-label={`XP de ${character.characterName}`}
									className="h-11 w-24 text-right tabular-nums"
									inputMode="numeric"
									value={value}
									placeholder="0"
									onChange={(event) =>
										patch({
											xpBy: {
												...form.xpBy,
												[character.id]: event.target.value
													.replace(/\D/g, "")
													.slice(0, 6),
											},
										})
									}
								/>
							</li>
						);
					})}
				</ul>
				{absent.length > 0 && (
					<div className="flex flex-wrap items-center gap-2">
						<p className="text-sm text-muted-foreground">
							Não marcados como presentes:
						</p>
						{absent.map(({ id, characterName }) => (
							<Button
								key={id}
								type="button"
								size="touch"
								variant="outline"
								className="max-w-full text-muted-foreground"
								onClick={() => patch({ attendees: [...form.attendees, id] })}
							>
								<Plus className="size-4" aria-hidden />
								<span className="truncate">Incluir {characterName}</span>
							</Button>
						))}
					</div>
				)}
			</section>
			<section className="space-y-3">
				<div className="flex min-h-11 items-center justify-between gap-3">
					<h3 className="text-sm font-semibold">Tesouro na mochila</h3>
					<Button
						type="button"
						size="touch"
						variant="ghost"
						aria-expanded={adding}
						onClick={() => setAdding(!adding)}
					>
						{adding ? "Fechar" : "Adicionar"}
					</Button>
				</div>
				{adding && <PartyLootForm compact />}
				{!loot.length && !adding && (
					<p className="text-sm text-muted-foreground">
						A mochila está vazia. Adicione o que o grupo achou hoje.
					</p>
				)}
				{loot.map((item) => {
					const { each, left } = splitEvenly(item.quantity, present.length);
					const label = lootLabel(item, item.quantity);
					const saved = form.loot[item.id] ?? "";
					const choice =
						saved === SPLIT || form.attendees.includes(saved) ? saved : "";
					return (
						<div
							key={item.id}
							className="grid gap-2 rounded-xl border border-border/70 p-3.5 sm:grid-cols-[minmax(0,1fr)_14rem] sm:items-center"
						>
							<p className="flex items-center gap-2 text-sm font-medium [overflow-wrap:anywhere]">
								{item.coin ? (
									<Coins className="size-4 shrink-0 text-primary" aria-hidden />
								) : (
									<Package
										className="size-4 shrink-0 text-primary"
										aria-hidden
									/>
								)}
								{label}
							</p>
							<Select
								aria-label={`Destino de ${label}`}
								value={choice}
								onChange={(event) =>
									patch({
										loot: { ...form.loot, [item.id]: event.target.value },
									})
								}
							>
								<option value="">Fica na mochila</option>
								{each > 0 && present.length > 1 && (
									<option value={SPLIT}>
										{`Dividir: ${each.toLocaleString("pt-BR")} para cada`}
									</option>
								)}
								{present.map(({ id, characterName }) => (
									<option key={id} value={id}>
										{characterName}
									</option>
								))}
							</Select>
							{choice === SPLIT && left > 0 && (
								<p className="text-xs text-muted-foreground sm:col-span-2">
									Sobra {lootLabel(item, left)} na mochila.
								</p>
							)}
						</div>
					);
				})}
			</section>
		</div>
	);
}

function ReviewRow({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	return (
		<div className="grid gap-1 px-4 py-3 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-4">
			<dt className="text-sm text-muted-foreground">{label}</dt>
			<dd className="min-w-0 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">
				{children}
			</dd>
		</div>
	);
}

function ReviewStep({
	form,
	characters,
	loot,
	canReward,
}: Omit<StepProps, "patch"> & {
	loot: readonly PartyLootItem[];
	canReward: boolean;
}) {
	const { awards, deliveries } = rewardsOf(form);
	const present = characters.filter(({ id }) => form.attendees.includes(id));
	return (
		<div className="space-y-5">
			<dl className="divide-y divide-border/50 rounded-xl border border-border/70">
				<ReviewRow label={`Sessão nº ${form.number || "?"}`}>
					<span className="font-semibold">
						{form.title.trim() || (
							<span className="text-destructive">Falta o título</span>
						)}
					</span>
					<span className="text-muted-foreground">
						{[form.date, form.duration].filter(Boolean).map((v) => `\n${v}`)}
					</span>
				</ReviewRow>
				<ReviewRow label="O que aconteceu">
					{form.summary.trim() || "Sem resumo"}
				</ReviewRow>
				<ReviewRow label="Onde paramos">
					{form.cliffhanger.trim() || "Em branco"}
				</ReviewRow>
				{form.events.trim() && (
					<ReviewRow label="Acontecimentos">{form.events.trim()}</ReviewRow>
				)}
			</dl>
			{canReward && present.length > 0 && (
				<section className="space-y-2">
					<h3 className="text-sm font-semibold">O que entra nas fichas</h3>
					<ul className="divide-y divide-border/50 rounded-xl border border-border/70">
						{present.map((character) => {
							const xp =
								awards.find(({ characterId }) => characterId === character.id)
									?.xp ?? 0;
							const items = deliveries.flatMap(
								({ lootId, characterId, quantity }) => {
									const item = loot.find(({ id }) => id === lootId);
									return item && characterId === character.id
										? [lootLabel(item, quantity)]
										: [];
								},
							);
							const level = xp
								? levelReachedByXp(character, (Number(character.xp) || 0) + xp)
								: null;
							return (
								<li key={character.id} className="space-y-1 px-4 py-3 text-sm">
									<div className="flex flex-wrap justify-between gap-x-4">
										<span className="font-medium">
											{character.characterName}
										</span>
										<span className="tabular-nums text-muted-foreground">
											{[xp && `+${xp.toLocaleString("pt-BR")} XP`, ...items]
												.filter(Boolean)
												.join(" · ") || "Nada"}
										</span>
									</div>
									{level && (
										<p className="flex items-center gap-1.5 text-xs text-primary">
											<TrendingUp className="size-3.5" aria-hidden />
											Já tem XP para o nível {level}. O nível só muda na ficha.
										</p>
									)}
								</li>
							);
						})}
					</ul>
				</section>
			)}
			<p className="text-sm text-muted-foreground">
				A crônica fica visível para o grupo e o chat da mesa começa em branco.
				Só o mestre e o co-mestre poderão reler a conversa de hoje, na página da
				sessão.
			</p>
		</div>
	);
}

function Saved({ number, rewarded }: { number: number; rewarded: boolean }) {
	const close = useCloseSession((s) => s.close);
	return (
		<output className="block space-y-5 py-2">
			<div className="flex items-start gap-3">
				<span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
					<Check className="size-5" aria-hidden />
				</span>
				<p className="text-sm leading-relaxed text-muted-foreground">
					A crônica nº {number} foi gravada
					{rewarded ? " e as recompensas já estão nas fichas" : ""}. Na próxima
					vez, o grupo encontra “Onde paramos” ao abrir a mesa.
				</p>
			</div>
			<div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
				<Link
					to="/sessions"
					target="_blank"
					rel="noopener noreferrer"
					className="inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-medium text-primary focus-visible:ring-2"
				>
					Ver as crônicas
				</Link>
				<Button type="button" size="touch" onClick={close}>
					Voltar à mesa
				</Button>
			</div>
		</output>
	);
}

function Wizard({ form }: { form: CloseSessionForm }) {
	const [step, setStep] = useState(0);
	const patch = useCloseSession((s) => s.patch);
	const submit = useCloseSession((s) => s.submit);
	const restart = useCloseSession((s) => s.restart);
	const resumed = useCloseSession((s) => s.resumed);
	const saving = useCloseSession((s) => s.saving);
	const error = useCloseSession((s) => s.error);
	const allCharacters = useRPGStore((s) => s.characters);
	const partyLoot = useRPGStore((s) => s.partyLoot);
	const status = useRPGStore((s) => s.groupRecordsStatus);
	const loot = useMemo(
		() => partyLoot.filter(({ isClaimed }) => !isClaimed),
		[partyLoot],
	);
	const closedId = useCloseSession((s) => s.closedId);
	// Outra aba ou o co-mestre encerrou enquanto esta tela estava aberta.
	const closed = useRPGStore((s) =>
		s.sessions.find(
			({ id, feedSessionId }) =>
				id !== form.sessionId &&
				(id === closedId ||
					(form.feedSessionId && feedSessionId === form.feedSessionId)),
		),
	);
	const canReward = status === "ready";
	const last = step === STEPS.length - 1;
	const common = { form, patch, characters: allCharacters };

	return (
		<div className="flex min-h-0 flex-1 flex-col gap-4">
			<ol className="grid shrink-0 grid-cols-3 gap-2">
				{STEPS.map((name, index) => (
					<li key={name}>
						<button
							type="button"
							disabled={saving || (index > step && !form.title.trim())}
							aria-current={index === step ? "step" : undefined}
							onClick={() => setStep(index)}
							className={cn(
								"flex min-h-11 w-full items-center border-t-2 text-left text-sm transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-primary",
								index <= step
									? "border-primary"
									: "border-border text-muted-foreground",
								index === step && "font-semibold",
							)}
						>
							{name}
						</button>
					</li>
				))}
			</ol>
			<div
				key={step}
				className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-1"
			>
				{resumed && step === 0 && (
					<div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 rounded-xl border border-border/70 bg-card-elevated px-3.5 py-1 text-sm text-muted-foreground">
						Rascunho retomado de onde você parou.
						<Button
							type="button"
							variant="ghost"
							size="touch"
							onClick={() => void restart()}
						>
							<RotateCcw className="size-4" />
							Recomeçar
						</Button>
					</div>
				)}
				{step === 0 && <StoryStep {...common} privateNotes={canReward} />}
				{step === 1 &&
					(canReward ? (
						<RewardsStep {...common} loot={loot} />
					) : (
						<div className="space-y-3">
							<GroupRecordsNotice />
							<p className="text-sm text-muted-foreground">
								Por enquanto, só a crônica será gravada. Lance XP e tesouro
								direto nas fichas.
							</p>
						</div>
					))}
				{step === 2 && (
					<ReviewStep {...common} loot={loot} canReward={canReward} />
				)}
			</div>
			{closed ? (
				<div
					role="alert"
					className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-2 text-sm"
				>
					<p className="py-1 [overflow-wrap:anywhere]">
						Esta sessão já foi encerrada: crônica nº {closed.number}, “
						{closed.title}”. O que está aqui não foi gravado.
					</p>
					<Link
						to="/sessions/$sessionId"
						params={{ sessionId: closed.id }}
						search={{ edit: false }}
						target="_blank"
						rel="noopener noreferrer"
						className="inline-flex min-h-11 items-center font-medium text-primary focus-visible:ring-2"
					>
						Abrir a crônica
					</Link>
				</div>
			) : (
				error && (
					<p role="alert" className="shrink-0 text-sm text-destructive">
						{error}
					</p>
				)
			)}
			<div className="flex shrink-0 justify-between gap-2 border-t border-border/50 pt-4">
				<Button
					type="button"
					size="touch"
					variant="ghost"
					disabled={saving || step === 0}
					className={cn(step === 0 && "invisible")}
					onClick={() => setStep(step - 1)}
				>
					Voltar
				</Button>
				<Button
					type="button"
					size="touch"
					onClick={() => (last ? void submit() : setStep(step + 1))}
					disabled={
						saving ||
						status === "loading" ||
						(last && (!form.title.trim() || Boolean(closed)))
					}
				>
					{saving ? "Gravando…" : last ? "Encerrar e gravar" : "Continuar"}
				</Button>
			</div>
		</div>
	);
}

/** Fim da noite: crônica, XP e tesouro numa só revisão, gravados de uma vez. */
export function VTTCloseSession({ campaignId }: { campaignId: string }) {
	const open = useCloseSession((s) => s.campaignId === campaignId);
	const form = useCloseSession((s) => s.form);
	const saving = useCloseSession((s) => s.saving);
	const savedNumber = useCloseSession((s) => s.savedNumber);
	const close = useCloseSession((s) => s.close);
	const rewarded = useCloseSession((s) => s.rewarded);
	return (
		<Dialog
			open={open}
			disablePointerDismissal
			onOpenChange={(next) => {
				if (!next) close();
			}}
		>
			<DialogContent
				closeButtonSize="icon-touch"
				showCloseButton={!saving}
				className="vtt-dialog flex max-h-[92dvh] flex-col overflow-hidden p-4 sm:max-w-2xl sm:p-6"
			>
				<DialogHeader className="shrink-0 pr-10">
					<DialogTitle className="font-display text-xl leading-tight">
						{savedNumber === null ? "Encerrar a sessão" : "Sessão encerrada"}
					</DialogTitle>
					<DialogDescription className={cn(savedNumber !== null && "sr-only")}>
						Nada é gravado até você conferir tudo no último passo.
					</DialogDescription>
				</DialogHeader>
				{savedNumber !== null ? (
					<Saved number={savedNumber} rewarded={rewarded} />
				) : form ? (
					<Wizard key={form.sessionId} form={form} />
				) : (
					<output className="block py-10 text-center text-sm text-muted-foreground">
						Juntando o que aconteceu na mesa…
					</output>
				)}
			</DialogContent>
		</Dialog>
	);
}
