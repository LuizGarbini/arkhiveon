import { Check, ChevronDown, Lock, Users, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
	joinNames,
	WHISPER_PRIVACY_TEXT,
	WHISPER_UNAVAILABLE_TEXT,
} from "@/lib/vtt/feed-line";
import type { WhisperSupport } from "@/lib/vtt/roll-store";

export interface FeedPerson {
	userId: string;
	name: string;
	detail: string | null;
	isGM: boolean;
	online: boolean;
}

const optionClass =
	"flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm select-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:opacity-50 [@media(hover:hover)]:hover:bg-muted";

/** Quem lê a próxima mensagem, sempre escrito antes do campo de envio. */
export function FeedRecipients({
	people,
	value,
	onChange,
	isGM,
	support,
}: {
	people: readonly FeedPerson[];
	value: readonly string[];
	onChange: (next: string[]) => void;
	isGM: boolean;
	support: WhisperSupport;
}) {
	const [open, setOpen] = useState(false);
	const unavailable = support === "unavailable";
	const names = joinNames(
		value.map(
			(id) =>
				people.find((person) => person.userId === id)?.name ??
				"alguém que saiu da mesa",
		),
	);
	const masterReads =
		isGM ||
		people.some((person) => person.isGM && value.includes(person.userId));
	const toggle = (userId: string) =>
		onChange(
			value.includes(userId)
				? value.filter((id) => id !== userId)
				: [...value, userId],
		);

	return (
		<div className="flex min-w-0 items-center gap-2">
			<Popover open={open} onOpenChange={setOpen}>
				<PopoverTrigger
					type="button"
					className="flex min-h-11 min-w-0 shrink items-center gap-1.5 rounded-lg px-2 text-left text-sm text-foreground select-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none [@media(hover:hover)]:hover:bg-muted"
				>
					{value.length ? (
						<Lock className="size-3.5 shrink-0 text-primary" aria-hidden />
					) : (
						<Users
							className="size-3.5 shrink-0 text-muted-foreground"
							aria-hidden
						/>
					)}
					{/* Os nomes quebram a linha: cortar esconderia quem vai ler. */}
					<span className="min-w-0 py-1 leading-snug [overflow-wrap:anywhere]">
						{value.length ? `Sussurro para ${names}` : "Para toda a mesa"}
						{value.length > 0 && (
							<span className="block text-xs text-muted-foreground">
								{masterReads ? "Só vocês leem" : "Só vocês leem. O mestre não."}
							</span>
						)}
					</span>
					<ChevronDown
						className="size-3.5 shrink-0 text-muted-foreground"
						aria-hidden
					/>
				</PopoverTrigger>
				<PopoverContent
					align="start"
					side="top"
					aria-label="Quem vai ler"
					className="max-h-[min(24rem,var(--available-height))] w-72 gap-1 overflow-y-auto p-2"
				>
					<button
						type="button"
						aria-pressed={!value.length}
						className={optionClass}
						onClick={() => {
							onChange([]);
							setOpen(false);
						}}
					>
						<Check
							className={cn("size-4 shrink-0", value.length && "invisible")}
							aria-hidden
						/>
						Toda a mesa
					</button>
					<p className="border-t border-border/60 px-2 pt-2 text-xs text-muted-foreground">
						Ou sussurre para
					</p>
					{people.map((person) => (
						<button
							key={person.userId}
							type="button"
							aria-pressed={value.includes(person.userId)}
							disabled={unavailable}
							className={optionClass}
							onClick={() => toggle(person.userId)}
						>
							<Check
								className={cn(
									"size-4 shrink-0",
									!value.includes(person.userId) && "invisible",
								)}
								aria-hidden
							/>
							<span className="min-w-0 truncate">
								{person.name}
								{person.detail && (
									<span className="text-muted-foreground">
										{" "}
										· {person.detail}
									</span>
								)}
							</span>
							{!person.online && (
								<span className="ml-auto shrink-0 text-xs text-muted-foreground">
									Ausente
								</span>
							)}
						</button>
					))}
					{!people.length && (
						<p className="px-2 py-2 text-sm text-muted-foreground">
							Ainda não há mais ninguém nesta mesa.
						</p>
					)}
					<p className="px-2 pt-1 pb-1 text-xs text-muted-foreground">
						{unavailable ? WHISPER_UNAVAILABLE_TEXT : WHISPER_PRIVACY_TEXT}
					</p>
				</PopoverContent>
			</Popover>
			{value.length > 0 && (
				<Button
					type="button"
					variant="ghost"
					size="icon"
					aria-label="Cancelar sussurro"
					className="ml-auto size-11 shrink-0 text-muted-foreground"
					onClick={() => onChange([])}
				>
					<X className="size-4" aria-hidden />
				</Button>
			)}
		</div>
	);
}
