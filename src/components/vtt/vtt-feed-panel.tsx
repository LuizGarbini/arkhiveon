import {
	ArrowDown,
	Dices,
	Feather,
	Lock,
	Minus,
	MoreHorizontal,
	Plus,
	SendHorizontal,
	X,
} from "lucide-react";
import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import { BottomSheet } from "@/components/bottom-sheet";
import {
	useIsMobile,
	useIsPhone,
} from "@/components/character-sheet/view/number-detail";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/auth";
import { useActiveCampaignRole, useRPGStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { useBattleLog } from "@/lib/vtt/battle-log";
import { useCloseSession } from "@/lib/vtt/close-session-store";
import { DEATH_SAVE_LABEL, deathRollText } from "@/lib/vtt/death-save";
import {
	changeDiceCount,
	DICE_COUNT_MAX,
	tryParseDiceFormula,
} from "@/lib/vtt/dice";
import {
	CHAT_MESSAGE_MAX,
	canSendChat,
	continuesPrevious,
	FEED_EMPTY_TEXT,
	FEED_UNAVAILABLE_TEXT,
	type FeedLineView,
	feedLineView,
	formatFeedTime,
	isAttackRoll,
	isNarration,
	joinNames,
	keptDie,
	parseChatCommand,
	QUICK_DICE_FACES,
	type RolledDie,
	rolledDice,
	rollHighlight,
	SECRET_ROLL_TEXT,
	SESSION_DIALOG_BODY,
	SESSION_DIALOG_TITLE,
	SESSION_STARTED_TEXT,
	WHISPER_UNAVAILABLE_TEXT,
} from "@/lib/vtt/feed-line";
import {
	beginFeedSession,
	deliver,
	loadFeed,
	subscribeFeed,
} from "@/lib/vtt/feed-sync";
import { useRollInAir } from "@/lib/vtt/roll-reveal";
import {
	type OutboxItem,
	selectFeedMembers,
	selectOutbox,
	selectRollEntries,
	selectRollResults,
	type TableFeedEntry,
	type TableRollResult,
	useRollStore,
} from "@/lib/vtt/roll-store";
import { stage } from "@/lib/vtt/stage";
import { tokenInitials } from "@/lib/vtt/token-initials";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { BattleLines } from "./battle-lines";
import { useFeedScroll } from "./use-feed-scroll";
import { damageCountLabel, usePendingDamage } from "./use-pending-damage";
import { VTTDieIcon } from "./vtt-die-icon";
import { type FeedPerson, FeedRecipients } from "./vtt-feed-recipients";
import { VTTTargetedDamage } from "./vtt-targeted-damage";

const FORMULA_HINT = "Fórmula inválida. Use XdY+Z, por exemplo 2d6+3.";
const CHAT_LIMIT_HINT = "A mensagem pode ter até 2000 caracteres.";

const WHISPER_ROLL_HINT =
	"Rolagens não vão em sussurro. Volte para toda a mesa para rolar.";

function characterIdForRoll(): string | null {
	const { selectedTokenIds, tokens } = useVTTStore.getState();
	const token = tokens.find((item) => item.id === selectedTokenIds[0]);
	return token?.characterId ?? null;
}

const dieButtonClass =
	"group relative flex min-h-[60px] max-sm:min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl bg-background/50 px-0 text-[11px] font-semibold tabular-nums text-muted-foreground ring-1 ring-inset ring-border transition-[background-color,color,transform,box-shadow] duration-150 select-none active:scale-[0.96] disabled:opacity-50 [@media(hover:hover)]:hover:bg-primary/10 [@media(hover:hover)]:hover:text-primary [@media(hover:hover)]:hover:ring-primary/40";

const chipClass =
	"inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold ring-1 ring-inset transition-colors duration-150 active:scale-[0.98] disabled:opacity-50";

function FeedComposer({
	isGM,
	campaignId,
	sceneId,
	userId,
	people,
	outbox,
	onSend,
}: {
	isGM: boolean;
	campaignId: string;
	sceneId: string;
	userId: string | null;
	people: readonly FeedPerson[];
	outbox: readonly OutboxItem[];
	onSend: () => void;
}) {
	const support = useRollStore((state) => state.whispers);
	const [recipients, setRecipients] = useState<string[]>([]);
	const compact = useIsPhone();
	const [diceOpen, setDiceOpen] = useState(false);
	const diceId = useId();
	const formulaId = useId();
	const messageId = useId();
	const [formula, setFormula] = useState("");
	const [combine, setCombine] = useState(false);
	const [mode, setMode] = useState("public");
	const [message, setMessage] = useState("");
	const parsed = formula.trim() ? tryParseDiceFormula(formula) : null;
	const formulaInvalid = formula.trim().length > 0 && !parsed;
	const selection = new Map<number, number>();
	for (const { count, faces } of parsed?.pools ?? [])
		selection.set(faces, (selection.get(faces) ?? 0) + count);
	const command = parseChatCommand(message);
	const commandInvalid = command.kind === "invalid-roll";
	const chatTooLong = message.trim().length > CHAT_MESSAGE_MAX;
	const rolling = outbox.some(
		(item) => item.content.kind === "roll" && item.status === "sending",
	);
	const secret = isGM && mode === "secret";
	const whispering = recipients.length > 0;
	const whisperRoll = whispering && command.kind !== "chat";
	const canSubmitMessage = whispering
		? command.kind === "chat" &&
			canSendChat(message) &&
			support !== "unavailable"
		: command.kind === "roll"
			? !rolling
			: command.kind === "chat" && canSendChat(message);

	const send = (content: OutboxItem["content"]) => {
		onSend();
		void deliver({
			clientKey: crypto.randomUUID(),
			campaignId,
			sceneId,
			authorId: userId ?? "",
			characterId: characterIdForRoll(),
			content,
			status: "error",
		});
	};
	const sendRoll = (raw: string) => {
		send({ kind: "roll", formula: raw, secret });
		// No celular a bandeja fecha para o resultado aparecer no histórico.
		if (compact && !combine) setDiceOpen(false);
	};

	return (
		<div
			data-vtt-composer=""
			className="-mx-1 flex min-h-0 max-h-[72%] flex-col gap-2.5 overflow-y-auto overscroll-contain border-t border-border px-1 pt-3 pb-1"
		>
			<form
				id={diceId}
				aria-label="Bandeja de dados"
				className={cn(
					"flex min-h-0 shrink-0 flex-col gap-2.5 rounded-2xl bg-background/40 p-2.5 ring-1 ring-inset ring-border",
					compact && !diceOpen && "hidden",
				)}
				onSubmit={(event) => {
					event.preventDefault();
					if (!parsed || rolling) return;
					sendRoll(parsed.formula);
				}}
			>
				<div className="flex items-center justify-between gap-2">
					<p className="flex items-center gap-2 pl-1 text-sm font-semibold text-foreground">
						{secret && <Lock aria-hidden className="size-3.5 text-primary" />}
						{combine ? "Monte a rolagem" : "Toque para rolar"}
					</p>
					<div className="flex items-center gap-1">
						{combine && formula && (
							<button
								type="button"
								className={cn(
									chipClass,
									"text-muted-foreground ring-transparent [@media(hover:hover)]:hover:text-foreground",
								)}
								onClick={() => setFormula("")}
							>
								Limpar seleção
							</button>
						)}
						<button
							type="button"
							aria-pressed={combine}
							onClick={() => setCombine((current) => !current)}
							className={cn(
								chipClass,
								combine
									? "bg-primary/15 text-primary ring-primary/40"
									: "text-muted-foreground ring-border [@media(hover:hover)]:hover:text-foreground",
							)}
						>
							<Plus aria-hidden className="size-3.5" />
							Combinar dados
						</button>
					</div>
				</div>
				{whispering && (
					<p className="flex items-center gap-1.5 rounded-xl bg-primary/10 px-3 py-2 text-xs text-foreground">
						<Lock aria-hidden className="size-3.5 shrink-0 text-primary" />
						Os dados rolam para toda a mesa, não só para quem recebe o sussurro.
					</p>
				)}
				<div className="grid grid-cols-7 gap-1.5 max-[360px]:grid-cols-4">
					{QUICK_DICE_FACES.map((faces) => {
						const count = selection.get(faces) ?? 0;
						return (
							<button
								key={faces}
								type="button"
								className={cn(
									dieButtonClass,
									combine &&
										count > 0 &&
										"bg-primary/15 text-primary ring-primary/50",
								)}
								disabled={
									rolling ||
									(combine &&
										(formulaInvalid || (parsed?.count ?? 0) >= DICE_COUNT_MAX))
								}
								aria-label={
									combine ? `Adicionar d${faces}` : `Rolar 1d${faces}`
								}
								onClick={() => {
									if (combine)
										setFormula((current) => changeDiceCount(current, faces, 1));
									else sendRoll(`1d${faces}`);
								}}
							>
								<VTTDieIcon
									faces={faces}
									className="size-7 transition-transform duration-200 [@media(hover:hover)]:group-hover:-rotate-12"
								/>
								<span aria-hidden>d{faces}</span>
								{combine && count > 0 && (
									<span
										aria-hidden
										className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground shadow"
									>
										{count}
									</span>
								)}
							</button>
						);
					})}
				</div>
				{!combine && (
					<div className="grid grid-cols-2 gap-1.5">
						{(
							[
								["kh1", "Vantagem", "Rola 2d20 e fica com o maior"],
								["kl1", "Desvantagem", "Rola 2d20 e fica com o menor"],
							] as const
						).map(([keep, label, hint]) => (
							<button
								key={keep}
								type="button"
								title={hint}
								aria-label={`${label}: ${hint}`}
								disabled={rolling}
								onClick={() => sendRoll(`2d20${keep}`)}
								className={cn(
									chipClass,
									"justify-center rounded-xl text-muted-foreground ring-border [@media(hover:hover)]:hover:bg-accent [@media(hover:hover)]:hover:text-foreground",
								)}
							>
								<VTTDieIcon faces={20} className="size-4" />
								{label}
							</button>
						))}
					</div>
				)}
				{combine && selection.size > 0 && (
					<div className="flex flex-wrap gap-1.5">
						{Array.from(selection, ([faces, count]) => (
							<button
								key={faces}
								type="button"
								aria-label={`Remover um d${faces}`}
								className={cn(
									chipClass,
									"bg-primary/10 text-primary ring-primary/30 tabular-nums",
								)}
								onClick={() =>
									setFormula((current) => changeDiceCount(current, faces, -1))
								}
							>
								{count}d{faces}
								<Minus aria-hidden className="size-3.5" />
							</button>
						))}
					</div>
				)}
				<div className="flex flex-wrap items-center gap-2">
					<label htmlFor={formulaId} className="sr-only">
						Fórmula
					</label>
					<div className="relative min-w-28 flex-1">
						<Dices
							aria-hidden="true"
							className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
						/>
						<Input
							id={formulaId}
							value={formula}
							onChange={(event) => setFormula(event.target.value)}
							placeholder="2d6+3"
							spellCheck={false}
							autoComplete="off"
							aria-invalid={formulaInvalid || undefined}
							className="h-11 min-h-[44px] rounded-xl bg-background/60 pl-9 font-mono"
						/>
					</div>
					{isGM && (
						<Select
							aria-label="Modo da rolagem"
							value={mode}
							disabled={rolling}
							className="h-[44px] min-h-[44px] w-[8.5rem] shrink-0 rounded-xl"
							onChange={(event) => setMode(event.target.value)}
						>
							<option value="public">Pública</option>
							<option value="secret">Secreta do mestre</option>
						</Select>
					)}
					<Button
						type="submit"
						className="h-11 min-h-[44px] shrink-0 gap-1.5 rounded-xl px-5 font-semibold"
						disabled={!parsed || rolling}
					>
						{rolling
							? "Rolando…"
							: combine && parsed
								? `Rolar ${parsed.count} ${parsed.count === 1 ? "dado" : "dados"}`
								: "Rolar"}
					</Button>
				</div>
				{formulaInvalid && (
					<p role="alert" className="text-sm text-destructive">
						{FORMULA_HINT}
					</p>
				)}
			</form>
			<form
				className="flex shrink-0 flex-col gap-1.5"
				onSubmit={(event) => {
					event.preventDefault();
					if (!canSubmitMessage) return;
					// A fila guarda o texto daqui em diante, inclusive se falhar.
					setMessage("");
					if (command.kind === "roll") sendRoll(command.formula);
					else if (whispering)
						send({ kind: "whisper", message, recipientIds: recipients });
					else send({ kind: "chat", message });
				}}
			>
				<FeedRecipients
					people={people}
					value={recipients}
					onChange={setRecipients}
					isGM={isGM}
					support={support}
				/>
				<label htmlFor={messageId} className="sr-only">
					Mensagem
				</label>
				<div
					className={cn(
						"flex items-center gap-1 rounded-2xl bg-background/60 p-1 ring-1 ring-inset transition-shadow duration-150 focus-within:ring-2 focus-within:ring-primary/70",
						whispering ? "ring-primary/40" : "ring-border",
					)}
				>
					{compact && (
						<button
							type="button"
							aria-controls={diceId}
							aria-expanded={diceOpen}
							aria-label={secret ? "Dados secretos" : "Dados"}
							onClick={() => setDiceOpen((open) => !open)}
							className={cn(
								"flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors duration-150 active:scale-[0.96]",
								diceOpen
									? "bg-primary text-primary-foreground"
									: "text-primary [@media(hover:hover)]:hover:bg-accent",
							)}
						>
							<VTTDieIcon faces={20} className="size-6" />
						</button>
					)}
					{whispering && (
						<Lock aria-hidden className="ml-2 size-4 shrink-0 text-primary" />
					)}
					<input
						id={messageId}
						data-chat-message=""
						value={message}
						onChange={(event) => setMessage(event.target.value)}
						placeholder={
							whispering
								? "Escreva o sussurro"
								: compact
									? "Fale com a mesa ou /r 1d20"
									: "Fale com a mesa · /r 1d20+5 rola"
						}
						spellCheck={false}
						autoComplete="off"
						aria-invalid={chatTooLong || commandInvalid || undefined}
						className="h-11 min-h-[44px] min-w-0 flex-1 bg-transparent px-2.5 text-base text-foreground outline-none placeholder:text-muted-foreground/80 sm:text-[15px]"
					/>
					<button
						type="submit"
						aria-label="Enviar"
						disabled={!canSubmitMessage}
						className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm transition-[background-color,opacity,transform] duration-150 focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.96] disabled:bg-transparent disabled:text-muted-foreground disabled:opacity-60 disabled:shadow-none"
					>
						{command.kind === "roll" ? (
							<Dices className="size-[18px]" aria-hidden="true" />
						) : (
							<SendHorizontal className="size-[18px]" aria-hidden="true" />
						)}
					</button>
				</div>
				{whisperRoll && (
					<p role="alert" className="text-sm text-destructive">
						{WHISPER_ROLL_HINT}
					</p>
				)}
				{whispering && support === "unavailable" && (
					<p role="alert" className="text-sm text-destructive">
						{WHISPER_UNAVAILABLE_TEXT}
					</p>
				)}
				{!whispering && commandInvalid && message.trim().length > 2 && (
					<p role="alert" className="text-sm text-destructive">
						{FORMULA_HINT}
					</p>
				)}
				{chatTooLong && (
					<p role="alert" className="text-sm text-destructive">
						{CHAT_LIMIT_HINT}
					</p>
				)}
			</form>
		</div>
	);
}

function SessionControl({
	campaignId,
	compact,
}: {
	campaignId: string;
	compact: boolean;
}) {
	const [open, setOpen] = useState(false);
	const [menuOpen, setMenuOpen] = useState(false);
	const [starting, setStarting] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const role = useActiveCampaignRole();
	// O segundo mestre conduz a mesa, mas a crônica é de quem cuida da campanha.
	const canRecord = role === "owner" || role === "editor";

	const start = () => {
		if (starting) return;
		setStarting(true);
		setError(null);
		void beginFeedSession(campaignId).then((result) => {
			setStarting(false);
			if (result.ok) {
				setOpen(false);
				setError(null);
				return;
			}
			setError(result.message);
		});
	};

	const trigger =
		compact || canRecord ? (
			<Popover open={menuOpen} onOpenChange={setMenuOpen}>
				<PopoverTrigger
					type="button"
					aria-label="Ações do feed"
					className="flex size-[44px] items-center justify-center rounded-lg text-muted-foreground select-none focus-visible:ring-2 focus-visible:ring-primary [@media(hover:hover)]:hover:bg-muted [@media(hover:hover)]:hover:text-foreground"
				>
					<MoreHorizontal className="size-4" />
				</PopoverTrigger>
				<PopoverContent align="end" className="w-64 gap-2 p-2">
					{canRecord && (
						<Button
							type="button"
							variant="ghost"
							className="h-11 min-h-11 w-full justify-start px-3"
							onClick={() => {
								setMenuOpen(false);
								void useCloseSession.getState().open(campaignId);
							}}
						>
							Encerrar a sessão
						</Button>
					)}
					<Button
						type="button"
						variant="ghost"
						className="h-11 min-h-11 w-full justify-start px-3"
						onClick={() => {
							setMenuOpen(false);
							setOpen(true);
						}}
					>
						{canRecord ? "Só limpar o chat" : "Limpar o chat"}
					</Button>
				</PopoverContent>
			</Popover>
		) : (
			<Button
				type="button"
				variant="outline"
				aria-label="Limpar o chat da mesa"
				className="h-11 min-h-11 shrink-0 px-3"
				onClick={() => setOpen(true)}
			>
				Limpar o chat
			</Button>
		);

	return (
		<>
			{trigger}
			<Dialog
				open={open}
				disablePointerDismissal={starting}
				onOpenChange={(nextOpen) => {
					if (starting) return;
					setOpen(nextOpen);
					if (!nextOpen) setError(null);
				}}
			>
				<DialogContent className="max-sm:max-w-[calc(100%-1rem)]">
					<DialogTitle className="font-display text-lg font-semibold text-foreground">
						{SESSION_DIALOG_TITLE}
					</DialogTitle>
					<DialogDescription>{SESSION_DIALOG_BODY}</DialogDescription>
					{error && (
						<p role="alert" className="text-sm text-destructive">
							{error}
						</p>
					)}
					<div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
						<Button
							type="button"
							variant="outline"
							className="h-11 min-h-11 px-4"
							autoFocus
							disabled={starting}
							onClick={() => {
								if (starting) return;
								setOpen(false);
								setError(null);
							}}
						>
							Cancelar
						</Button>
						<Button
							type="button"
							className="h-11 min-h-11 px-4"
							disabled={starting}
							onClick={start}
						>
							{starting
								? "Limpando…"
								: error
									? "Tentar de novo"
									: "Limpar o chat"}
						</Button>
					</div>
				</DialogContent>
			</Dialog>
		</>
	);
}

function FeedAvatar({
	name,
	src,
	color,
}: {
	name: string;
	src?: string | null;
	color?: string;
}) {
	return (
		<Avatar
			className="mt-0.5 size-9 ring-2 ring-offset-2 ring-offset-card"
			style={{
				["--tw-ring-color" as string]: color ? `${color}aa` : "var(--border)",
			}}
		>
			{src ? <AvatarImage src={src} alt="" /> : null}
			<AvatarFallback
				className="text-[12px] font-semibold text-foreground"
				style={color ? { backgroundColor: `${color}2e`, color } : undefined}
			>
				{tokenInitials(name)}
			</AvatarFallback>
		</Avatar>
	);
}

interface FeedAuthor {
	name: string;
	/** Nome para as iniciais do avatar ("Você" usa o nome do jogador). */
	initialsOf: string;
	avatar: string | null;
	color?: string;
	isGM: boolean;
	/** Quem joga, quando a fala sai pelo personagem. */
	player: string | null;
	/** A fala é de quem está lendo. */
	mine: boolean;
}

function AuthorLine({
	author,
	time,
	align = "start",
}: {
	author: FeedAuthor;
	time: string;
	align?: "start" | "end";
}) {
	return (
		<div
			className={cn(
				"flex min-w-0 items-baseline gap-1.5",
				align === "end" && "flex-row-reverse",
			)}
		>
			<span className="truncate text-sm font-semibold text-foreground">
				{author.name}
			</span>
			{author.player && (
				<span className="truncate text-xs text-muted-foreground">
					{author.player}
				</span>
			)}
			{author.isGM && (
				<span className="shrink-0 rounded-full bg-primary/15 px-2 py-px text-[10px] font-bold text-primary">
					Mestre
				</span>
			)}
			<span
				className={cn(
					"shrink-0 text-[11px] text-muted-foreground tabular-nums",
					align === "end" ? "mr-auto" : "ml-auto",
				)}
			>
				{time}
			</span>
		</div>
	);
}

const dieToneClass: Record<RolledDie["tone"], string> = {
	max: "text-primary",
	min: "text-destructive",
	plain: "text-foreground/80",
};

function RollCard({
	author,
	time,
	label,
	view,
	result,
	sceneId,
}: {
	author: FeedAuthor;
	time: string;
	label: string | null;
	view: Extract<FeedLineView, { kind: "roll" }>;
	result: TableRollResult | undefined;
	sceneId: string | null;
}) {
	const inAir = useRollInAir(result?.rollId ?? "");
	const total = inAir ? null : view.total;
	const visible = total !== null && result;
	const dice = visible ? rolledDice(result.details) : [];
	const highlight =
		visible && isAttackRoll(label, result)
			? rollHighlight(result.details, label)
			: null;
	const kept = visible ? keptDie(result.details, label) : null;
	const note =
		visible && label === DEATH_SAVE_LABEL && result.details.rolls.length
			? deathRollText(result.total)
			: null;
	return (
		<li className="flex gap-2.5">
			<FeedAvatar
				name={author.initialsOf}
				src={author.avatar}
				color={author.color}
			/>
			<div className="min-w-0 flex-1">
				<AuthorLine author={author} time={time} />
				<div
					className={cn(
						"mt-1.5 rounded-2xl bg-background/55 p-3 ring-1 ring-inset transition-shadow duration-300",
						highlight === "critical"
							? "ring-primary/60 shadow-[0_0_24px_-6px_var(--primary-glow)]"
							: highlight === "fumble"
								? "ring-destructive/50"
								: "ring-border",
					)}
				>
					<div className="flex items-center gap-3">
						<div className="min-w-0 flex-1">
							<p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
								{view.secret && (
									<span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-muted px-2 py-px text-[10px] font-semibold text-foreground">
										<Lock className="size-3" aria-hidden="true" />
										<span>Secreta</span>
									</span>
								)}
								{label && (
									<span
										className={cn(
											"min-w-0 text-sm font-semibold text-foreground",
											result?.attackDamage
												? "[overflow-wrap:anywhere]"
												: "truncate",
										)}
									>
										{label}
									</span>
								)}
								{view.formula && (
									<span className="min-w-0 font-mono [overflow-wrap:anywhere]">
										{view.formula}
									</span>
								)}
							</p>
							{dice.length > 0 && (
								<ul
									aria-label="Dados"
									className="mt-2 flex flex-wrap items-center gap-1"
								>
									{dice.map((die, index) => (
										<li
											// biome-ignore lint/suspicious/noArrayIndexKey: dados são posicionais
											key={index}
											data-die-settle=""
											style={{ animationDelay: `${index * 60}ms` }}
											title={`d${die.faces}${die.discarded || (kept !== null && kept !== index) ? " descartado" : ""}`}
											className={cn(
												"relative flex size-9 items-center justify-center text-xs font-bold tabular-nums",
												die.discarded || (kept !== null && kept !== index)
													? "text-muted-foreground line-through opacity-60"
													: dieToneClass[die.tone],
											)}
										>
											<VTTDieIcon
												faces={die.faces}
												className="absolute inset-0 size-9"
											/>
											<span className="relative">{die.value}</span>
										</li>
									))}
									{view.modifier ? (
										<li className="px-1 text-sm font-semibold text-muted-foreground tabular-nums">
											{view.modifier > 0 ? `+${view.modifier}` : view.modifier}
										</li>
									) : null}
								</ul>
							)}
						</div>
						{inAir && (
							<output className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
								<VTTDieIcon
									faces={20}
									className="size-6 text-primary motion-safe:animate-spin [animation-duration:1.2s]"
								/>
								Rolando…
							</output>
						)}
						{total !== null && (
							<div
								className={cn(
									"flex min-w-16 shrink-0 flex-col items-center justify-center rounded-xl px-2 py-1.5",
									highlight === "critical"
										? "bg-primary/15"
										: highlight === "fumble"
											? "bg-destructive/10"
											: "bg-muted/60",
								)}
							>
								<p
									data-die-settle=""
									className={cn(
										"font-display text-[32px] leading-none font-semibold tabular-nums",
										highlight === "critical"
											? "text-primary"
											: highlight === "fumble"
												? "text-destructive"
												: "text-foreground",
									)}
								>
									{total}
								</p>
								{highlight && (
									<span
										className={cn(
											"mt-1 text-[11px] font-bold",
											highlight === "critical"
												? "text-primary"
												: "text-destructive",
										)}
									>
										{highlight === "critical" ? "Crítico" : "Falha crítica"}
									</span>
								)}
							</div>
						)}
					</div>
					{note && (
						<p className="mt-2 text-sm font-medium text-foreground">{note}</p>
					)}
					{total !== null && result?.attackDamage && (
						<VTTTargetedDamage rollId={result.rollId} sceneId={sceneId} />
					)}
				</div>
			</div>
		</li>
	);
}

function ChatLine({
	author,
	time,
	message,
	continued,
}: {
	author: FeedAuthor;
	time: string;
	message: string;
	continued: boolean;
}) {
	if (author.mine)
		return (
			<li
				className={cn("flex flex-col items-end pl-10", continued && "-mt-2.5")}
			>
				{!continued && (
					<div className="mb-1 w-full">
						<AuthorLine author={author} time={time} align="end" />
					</div>
				)}
				<p
					className={cn(
						messageClass,
						"max-w-full rounded-2xl bg-primary/15 px-3.5 py-2 ring-1 ring-inset ring-primary/25",
						!continued && "rounded-tr-md",
					)}
				>
					{message}
				</p>
			</li>
		);
	return (
		<li className={cn("flex gap-2.5 pr-6", continued && "-mt-2.5")}>
			{continued ? (
				<span aria-hidden className="w-9 shrink-0" />
			) : (
				<FeedAvatar
					name={author.initialsOf}
					src={author.avatar}
					color={author.color}
				/>
			)}
			<div className="flex min-w-0 flex-1 flex-col items-start">
				{!continued && (
					<div className="mb-1 w-full">
						<AuthorLine author={author} time={time} />
					</div>
				)}
				<p
					className={cn(
						messageClass,
						"max-w-full rounded-2xl bg-muted/70 px-3.5 py-2",
						!continued && "rounded-tl-md",
					)}
				>
					{message}
				</p>
			</div>
		</li>
	);
}

const messageClass =
	"text-[15px] leading-relaxed whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]";

function NarrationLine({
	time,
	message,
	continued,
}: {
	time: string;
	message: string;
	continued: boolean;
}) {
	return (
		<li
			className={cn(
				"relative rounded-2xl bg-primary/[0.07] px-4 py-3 ring-1 ring-inset ring-primary/20",
				continued && "-mt-2",
			)}
		>
			{!continued && (
				<p className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold text-primary">
					<span className="flex items-center gap-1.5">
						<Feather aria-hidden className="size-3.5" />
						Narração do mestre
					</span>
					<span className="font-normal text-muted-foreground tabular-nums">
						{time}
					</span>
				</p>
			)}
			<p className="text-[15px] leading-relaxed whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]">
				{message}
			</p>
		</li>
	);
}

/** O contorno tracejado e a linha "Sussurro" separam o que nem todos leem. */
function WhisperLine({
	route,
	time,
	message,
	continued,
}: {
	route: string;
	time: string;
	message: string;
	continued: boolean;
}) {
	return (
		<li
			className={cn(
				"rounded-2xl border border-dashed border-primary/45 bg-primary/[0.05] px-3.5 py-2.5",
				continued && "-mt-2",
			)}
		>
			{!continued && (
				<p className="mb-0.5 flex items-baseline gap-1.5 text-xs font-medium text-primary">
					<Lock className="size-3 shrink-0 self-center" aria-hidden />
					<span className="min-w-0 [overflow-wrap:anywhere]">
						Sussurro · {route}
					</span>
					<span className="ml-auto shrink-0 text-[11px] font-normal text-muted-foreground tabular-nums">
						{time}
					</span>
				</p>
			)}
			<p className={cn(messageClass, "italic")}>{message}</p>
		</li>
	);
}

/** Envio que a mesa ainda não confirmou: o texto fica aqui até confirmar. */
function OutboxLine({
	item,
	recipients,
}: {
	item: OutboxItem;
	recipients: string;
}) {
	const { content } = item;
	const failed = item.status === "error";
	return (
		<li className="flex flex-col items-end pl-10 text-right">
			{content.kind === "whisper" && (
				<p className="text-xs text-muted-foreground">
					Sussurro para {recipients}
				</p>
			)}
			<p className={cn(messageClass, "text-muted-foreground")}>
				{content.kind === "roll"
					? `${content.secret ? "Rolagem secreta" : "Rolagem"} de ${content.formula}`
					: content.message}
			</p>
			{failed ? (
				<div className="flex flex-wrap items-center gap-x-1">
					<p role="alert" className="w-full text-xs text-destructive">
						{content.kind === "roll" ? "Sem confirmação. " : "Não enviada. "}
						{item.error}
					</p>
					<Button
						type="button"
						variant="ghost"
						size="touch"
						className="-ml-3 px-3 text-primary"
						onClick={() => void deliver(item)}
					>
						Tentar de novo
					</Button>
					<Button
						type="button"
						variant="ghost"
						size="touch"
						className="px-3 text-muted-foreground"
						onClick={() => useRollStore.getState().removeOutbox(item.clientKey)}
					>
						Descartar
					</Button>
				</div>
			) : (
				<p className="text-xs text-muted-foreground">
					{content.kind === "roll" ? "Rolando…" : "Enviando…"}
				</p>
			)}
		</li>
	);
}

function FeedBody({ isGM, userId }: { isGM: boolean; userId: string | null }) {
	const campaignId = useRPGStore((state) => state.activeCampaignId);
	const sceneId = useVTTStore((state) => state.activeSceneId);
	const tokens = useVTTStore((state) => state.tokens);
	const onlineUsers = useVTTStore((state) => state.onlineUsers);
	const characters = useRPGStore((state) => state.characters);
	const status = useRollStore((state) => state.status);
	const entries = useRollStore(selectRollEntries);
	const results = useRollStore(selectRollResults);
	const sessionId = useRollStore((state) => state.sessionId);
	const sessionStartedAt = useRollStore((state) => state.sessionStartedAt);
	const sessionNumber = useRollStore((state) => state.sessionNumber);
	const members = useRollStore(selectFeedMembers);
	const allOutbox = useRollStore(selectOutbox);
	const outbox = useMemo(
		() =>
			allOutbox.filter(
				(item) =>
					item.campaignId === campaignId && item.authorId === (userId ?? ""),
			),
		[allOutbox, campaignId, userId],
	);
	const people = useMemo(() => {
		const names = new Map<string, string>();
		const avatars = new Map<string, string>();
		for (const character of characters) {
			if (character.characterName)
				names.set(character.id, character.characterName);
		}
		for (const token of tokens) {
			if (!token.characterId) continue;
			if (token.name && !names.has(token.characterId))
				names.set(token.characterId, token.name);
			if (token.avatarUrl && !avatars.has(token.characterId))
				avatars.set(token.characterId, token.avatarUrl);
		}
		const players = new Map(onlineUsers.map((user) => [user.userId, user]));
		const roles = new Map(
			members.map((member) => [member.userId, member.role]),
		);
		const owns = new Map<string, string>();
		for (const character of characters) {
			if (character.createdBy && character.characterName)
				owns.set(character.createdBy, character.characterName);
		}
		const handles = new Map(members.map((m) => [m.userId, m.handle]));
		const isMaster = (id: string) =>
			roles.has(id)
				? roles.get(id) === "owner"
				: Boolean(players.get(id)?.isGM);
		const table: FeedPerson[] = [
			...new Set([...roles.keys(), ...players.keys()]),
		]
			.filter((id) => id !== userId)
			.map((id) => {
				const isMasterHere = isMaster(id);
				const character = isMasterHere ? null : (owns.get(id) ?? null);
				const person = players.get(id)?.userName ?? handles.get(id) ?? null;
				return {
					userId: id,
					name: isMasterHere ? "Mestre" : (person ?? character ?? "Jogador"),
					detail: isMasterHere ? person : person ? character : null,
					isGM: isMasterHere,
					online: players.has(id),
				};
			})
			.sort(
				(a, b) =>
					Number(b.isGM) - Number(a.isGM) || a.name.localeCompare(b.name),
			);
		return { names, avatars, players, isMaster, table };
	}, [characters, tokens, onlineUsers, members, userId]);
	const pending = usePendingDamage();
	const [filter, setFilter] = useState<{
		sceneId: string;
		sessionId: string | null;
	} | null>(null);
	const staff = useVTTStore((s) => s.isGM || s.isCoGM);
	const pendingOnly = Boolean(
		staff &&
			filter &&
			filter.sceneId === sceneId &&
			filter.sessionId === sessionId,
	);
	const filteredIds = pendingOnly ? pending : null;
	const rows = useMemo(
		() =>
			entries
				.filter(
					(entry) =>
						!entry.recipientIds ||
						entry.authorId === userId ||
						entry.recipientIds.some((id) => id === userId),
				)
				.filter((entry) =>
					filteredIds
						? filteredIds.has(entry.id)
						: !sceneId || entry.sceneId === sceneId || entry.sceneId === null,
				)
				.slice()
				.sort(
					(a, b) =>
						a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
				),
		[entries, sceneId, filteredIds, userId],
	);

	const battleKey = useBattleLog((state) => state.key);
	const battleAll = useBattleLog((state) => state.lines);
	// Linhas da luta entram entre as rolagens, pela hora em que esta tela viu.
	const battle = useMemo(() => {
		if (pendingOnly || battleKey !== `${userId ?? "visita"}:${sceneId}`)
			return [];
		return battleAll.filter(
			(line) =>
				!sessionStartedAt ||
				Date.parse(line.at) >= Date.parse(sessionStartedAt),
		);
	}, [battleAll, battleKey, userId, sceneId, sessionStartedAt, pendingOnly]);
	const battleBetween = (index: number) => {
		if (!battle.length) return null;
		const from = index > 0 ? Date.parse(rows[index - 1].createdAt) : -Infinity;
		const to =
			index < rows.length ? Date.parse(rows[index].createdAt) : Infinity;
		return (
			<BattleLines
				lines={battle.filter(({ at }) => {
					const time = Date.parse(at);
					return time >= from && time < to;
				})}
			/>
		);
	};

	const scope = `${sceneId}:${sessionId}:${pendingOnly}`;
	const { attach, onScroll, toEnd, unseen } = useFeedScroll(
		scope,
		rows,
		userId,
	);

	if (!campaignId || !sceneId) return null;

	if (status === "idle" || status === "loading") {
		return (
			<output
				aria-busy="true"
				aria-label="Carregando feed"
				className="flex flex-col gap-2"
			>
				<Skeleton className="h-16 w-full rounded-2xl" />
				<Skeleton className="h-11 w-3/4 rounded-2xl" />
				<Skeleton className="h-16 w-full rounded-2xl" />
			</output>
		);
	}

	if (status === "unavailable") {
		return (
			<p className="py-6 text-center text-sm text-muted-foreground">
				{FEED_UNAVAILABLE_TEXT}
			</p>
		);
	}

	if (status === "error") {
		return (
			<div
				role="alert"
				className="flex flex-col items-center gap-3 py-6 text-center"
			>
				<p className="text-sm text-muted-foreground">
					Não foi possível carregar o feed.
				</p>
				<Button
					type="button"
					className="h-11 min-h-11 px-4"
					onClick={() => {
						useRollStore.getState().setStatus("loading");
						void loadFeed(campaignId);
					}}
				>
					Tentar de novo
				</Button>
			</div>
		);
	}

	const nameOf = (id: string) =>
		id === userId
			? "você"
			: (people.table.find((person) => person.userId === id)?.name ??
				"alguém que saiu da mesa");
	const isMasterEntry = (entry: TableFeedEntry) =>
		entry.authorId === userId ? isGM : people.isMaster(entry.authorId);
	const authorOf = (entry: TableFeedEntry): FeedAuthor => {
		const mine = Boolean(userId && entry.authorId === userId);
		const player = people.players.get(entry.authorId);
		const master = isMasterEntry(entry);
		// Na rolagem secreta, a ficha só vem no resultado que o mestre lê.
		const characterId = entry.characterId ?? results[entry.id]?.characterId;
		const characterName = characterId
			? people.names.get(characterId)
			: undefined;
		const known = people.table.find((p) => p.userId === entry.authorId);
		const name = characterName ?? (mine ? "Você" : (known?.name ?? "Jogador"));
		return {
			mine,
			name,
			initialsOf: characterName ?? player?.userName ?? name,
			avatar:
				(characterId && people.avatars.get(characterId)) ||
				player?.avatarUrl ||
				null,
			color: player?.color,
			isGM: master && Boolean(characterName || mine),
			player:
				characterName && !master
					? mine
						? "Você"
						: (player?.userName ?? null)
					: null,
		};
	};
	const whisperRoute = (entry: TableFeedEntry) => {
		const from = nameOf(entry.authorId);
		const character = entry.characterId
			? people.names.get(entry.characterId)
			: undefined;
		const sender = from[0].toUpperCase() + from.slice(1);
		return `${character ? `${character} (${from})` : sender} para ${joinNames((entry.recipientIds ?? []).map(nameOf))}`;
	};

	return (
		<div className="flex min-h-0 flex-1 flex-col gap-3">
			{(pending.size > 0 || pendingOnly) && (
				<Button
					type="button"
					size="touch"
					variant="outline"
					aria-pressed={pendingOnly}
					data-vtt-cede=""
					className="w-full shrink-0 justify-between gap-2 px-3 text-xs font-medium tabular-nums"
					onClick={() => setFilter(pendingOnly ? null : { sceneId, sessionId })}
				>
					{pendingOnly ? "Voltar ao histórico" : damageCountLabel(pending.size)}
					<span aria-hidden="true" className="text-primary">
						{pendingOnly ? damageCountLabel(pending.size) : "Filtrar"}
					</span>
				</Button>
			)}
			<div className="relative flex min-h-0 flex-1 flex-col">
				<div
					key={scope}
					ref={pendingOnly ? undefined : attach}
					onScroll={pendingOnly ? undefined : onScroll}
					role="log"
					aria-label="Rolagens e mensagens"
					className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pr-1"
				>
					<div className="flex shrink-0 grow flex-col">
						{!pendingOnly && sessionId && sessionNumber !== null && (
							<div className="mb-4 flex items-center gap-3 text-muted-foreground">
								<span
									aria-hidden
									className="h-px flex-1 bg-gradient-to-r from-transparent to-primary/40"
								/>
								<div className="text-center leading-tight">
									<p className="text-[11px] font-medium text-foreground/90">
										{SESSION_STARTED_TEXT}
									</p>
									{sessionStartedAt && (
										<p className="text-[11px] tabular-nums">
											{formatFeedTime(sessionStartedAt)}
										</p>
									)}
								</div>
								<span
									aria-hidden
									className="h-px flex-1 bg-gradient-to-l from-transparent to-primary/40"
								/>
							</div>
						)}
						{pendingOnly && rows.length === 0 && (
							<output className="m-auto px-2 py-4 text-sm text-muted-foreground">
								Nenhum dano pendente nesta cena.
							</output>
						)}
						{!pendingOnly &&
							rows.length === 0 &&
							!outbox.length &&
							!battle.length && (
								<div className="m-auto flex flex-col items-center gap-2.5 py-8 text-center">
									<span className="flex size-16 items-center justify-center rounded-full bg-primary/10 text-primary ring-1 ring-primary/25">
										<VTTDieIcon faces={20} className="size-9" />
									</span>
									<p className="font-display text-base font-semibold text-foreground">
										A mesa está em silêncio
									</p>
									{!sessionId && (
										<p className="text-sm text-muted-foreground">
											{FEED_EMPTY_TEXT}
										</p>
									)}
									<p className="max-w-56 text-xs text-muted-foreground">
										Role um dado abaixo ou escreva para a mesa. Rolagens da
										ficha também aparecem aqui.
									</p>
								</div>
							)}
						{(rows.length > 0 || outbox.length > 0 || battle.length > 0) && (
							<ul className="flex flex-col gap-4">
								{rows.map((entry, index) => (
									<Fragment key={entry.id}>
										{battleBetween(index)}
										{(() => {
											const view = feedLineView(entry, results[entry.id], isGM);
											const time = formatFeedTime(entry.createdAt);
											if (view.kind === "secret") {
												return (
													<li className="flex items-center gap-2 rounded-2xl bg-muted/50 px-3.5 py-2.5">
														<Lock
															className="size-4 shrink-0 text-muted-foreground"
															aria-hidden="true"
														/>
														<span className="text-sm text-muted-foreground">
															{SECRET_ROLL_TEXT}
														</span>
														<span className="ml-auto text-[11px] text-muted-foreground tabular-nums">
															{time}
														</span>
													</li>
												);
											}
											const continued = continuesPrevious(
												rows[index - 1],
												entry,
											);
											if (view.kind === "whisper") {
												return (
													<WhisperLine
														route={whisperRoute(entry)}
														time={time}
														message={view.message}
														continued={continued}
													/>
												);
											}
											if (view.kind === "chat") {
												if (isNarration(entry, isMasterEntry(entry)))
													return (
														<NarrationLine
															time={time}
															message={view.message}
															continued={continued}
														/>
													);
												return (
													<ChatLine
														author={authorOf(entry)}
														time={time}
														message={view.message}
														continued={continued}
													/>
												);
											}
											return (
												<RollCard
													author={authorOf(entry)}
													time={time}
													label={
														entry.label ?? results[entry.id]?.label ?? null
													}
													view={view}
													result={results[entry.id]}
													sceneId={entry.sceneId}
												/>
											);
										})()}
									</Fragment>
								))}
								{battleBetween(rows.length)}
								{!pendingOnly &&
									outbox.map((item) => (
										<OutboxLine
											key={item.clientKey}
											item={item}
											recipients={
												item.content.kind === "whisper"
													? joinNames(item.content.recipientIds.map(nameOf))
													: ""
											}
										/>
									))}
							</ul>
						)}
					</div>
				</div>
				{unseen > 0 && (
					<Button
						type="button"
						size="touch"
						className="absolute bottom-1 left-1/2 -translate-x-1/2 gap-1.5 rounded-full px-4 tabular-nums shadow-lg"
						onClick={toEnd}
					>
						{unseen === 1 ? "1 nova" : `${unseen} novas`}
						<ArrowDown className="size-4" aria-hidden="true" />
					</Button>
				)}
			</div>
			<div className={pendingOnly ? "hidden" : "contents"}>
				<FeedComposer
					isGM={isGM}
					campaignId={campaignId}
					sceneId={sceneId}
					userId={userId}
					people={people.table}
					outbox={outbox}
					onSend={toEnd}
				/>
			</div>
		</div>
	);
}

export function VTTFeedPanel({
	previewPlayer = false,
}: {
	previewPlayer?: boolean;
} = {}) {
	const campaignId = useRPGStore((state) => state.activeCampaignId);
	const sceneId = useVTTStore((state) => state.activeSceneId);
	const panelOpen = useRollStore((state) => state.panelOpen);
	const isGM = useVTTStore((state) => state.isGM);
	const isMobile = useIsMobile();
	const { user } = useAuth();
	const userId = user?.id ?? null;
	const status = useRollStore((state) => state.status);

	const sawRole = useRef(false);

	useEffect(() => {
		if (!campaignId) return;
		return subscribeFeed(campaignId, userId);
	}, [campaignId, userId]);

	// A primeira leitura pode acontecer antes da mesa saber quem é o mestre.
	// Quando o papel chega, busca de novo: a policy entrega o valor só ao mestre.
	useEffect(() => {
		if (!campaignId) return;
		if (!sawRole.current) {
			sawRole.current = true;
			return;
		}
		if (isGM || !isGM) void loadFeed(campaignId, { quiet: true });
	}, [campaignId, isGM]);

	if (!panelOpen || !sceneId || previewPlayer) return null;

	const header = (
		<div
			data-vtt-cede=""
			className="flex shrink-0 items-center gap-2 border-b border-border/60 pb-2"
		>
			<h2 className="flex min-w-0 flex-1 items-center gap-2.5 pl-1 font-display text-base font-semibold text-foreground">
				<span className="flex size-8 items-center justify-center rounded-full bg-primary/15 text-primary">
					<VTTDieIcon faces={20} className="size-5" />
				</span>
				Rolagens e chat
			</h2>
			{isGM && status === "ready" && campaignId && (
				<SessionControl campaignId={campaignId} compact={isMobile} />
			)}
			<button
				type="button"
				aria-label="Fechar rolagens e chat"
				data-vtt-back=""
				onClick={() => useRollStore.getState().setPanelOpen(false)}
				className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98] [@media(hover:hover)]:hover:bg-accent [@media(hover:hover)]:hover:text-foreground"
			>
				<X className="size-4" />
			</button>
		</div>
	);

	const body = <FeedBody isGM={isGM} userId={userId} />;

	if (isMobile) {
		return (
			<BottomSheet
				open
				modal={false}
				onOpenChange={(next) => {
					if (!next) useRollStore.getState().setPanelOpen(false);
				}}
				title="Rolagens e chat"
				aria-label="Rolagens e chat"
				className="vtt-dialog h-[min(85dvh,44rem,max(30rem,64dvh))] grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] overflow-hidden"
				titleClassName="flex h-[44px] items-center pr-32 font-display text-base font-semibold text-foreground"
			>
				<div
					data-testid="feed-panel"
					className="flex min-h-0 min-w-0 flex-1 flex-col gap-3"
				>
					<div className="absolute top-7 right-4 flex items-center gap-1">
						{isGM && status === "ready" && campaignId && (
							<SessionControl campaignId={campaignId} compact />
						)}
						<Button
							type="button"
							size="touch"
							variant="ghost"
							aria-label="Fechar rolagens e chat"
							onClick={() => useRollStore.getState().setPanelOpen(false)}
						>
							Fechar
						</Button>
					</div>
					{body}
				</div>
			</BottomSheet>
		);
	}

	return (
		<aside
			aria-label="Rolagens e chat"
			data-testid="feed-panel"
			{...stage("panel")}
			className="pointer-events-auto absolute top-32 right-3 bottom-4 z-[31] flex w-[min(28rem,calc(100vw-6.5rem))] min-h-0 flex-col gap-3 overflow-hidden rounded-2xl border border-border/70 bg-card/95 p-3.5 shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-right-2 duration-200"
		>
			{header}
			{body}
		</aside>
	);
}
