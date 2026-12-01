import { Link2 } from "lucide-react";
import {
	type ComponentProps,
	type KeyboardEvent,
	useId,
	useRef,
	useState,
} from "react";
import {
	type Control,
	type FieldPath,
	type FieldValues,
	useController,
} from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useMentionCatalog } from "@/lib/campaign-mentions";
import { ENTITY_KIND_LABELS } from "@/lib/entity-links";
import {
	addInlineMention,
	editInlineMentions,
	findMentionQuery,
	getInlineMentions,
	type MentionTarget,
	plainMentionText,
	removeInlineMention,
	searchMentions,
} from "@/lib/inline-mentions";

type MentionTextareaProps = Omit<
	ComponentProps<"textarea">,
	"value" | "onChange" | "defaultValue"
> & {
	value: string;
	onValueChange: (text: string) => void;
};

export function MentionTextarea({
	value,
	onValueChange,
	ref,
	...props
}: MentionTextareaProps) {
	const input = useRef<HTMLTextAreaElement>(null);
	const [selection, setSelection] = useState<{
		start: number;
		end: number;
	} | null>(null);
	const [dismissed, setDismissed] = useState(false);
	const [explicit, setExplicit] = useState<{
		start: number;
		end: number;
		label: string;
	}>();
	const [highlight, setHighlight] = useState(0);
	const [lookup, setLookup] = useState("");
	const searchBox = useRef<HTMLInputElement>(null);
	const resultsId = useId();
	const text = plainMentionText(value);
	const mentions = getInlineMentions(value);
	const candidate =
		selection && selection.start === selection.end
			? findMentionQuery(text, selection.start)
			: null;
	const query = explicit
		? { from: explicit.start, to: explicit.end, text: lookup, explicit: true }
		: candidate &&
				!mentions.some(
					(mention) =>
						mention.from < candidate.to && mention.to > candidate.from,
				)
			? candidate
			: null;
	const catalog = useMentionCatalog(Boolean(selection || explicit));
	const options =
		query && !dismissed
			? searchMentions(catalog, query.text, query.explicit)
			: [];
	const activeOption = options[highlight % (options.length || 1)];
	const showOptions = options.length > 0;
	const showPanel = !props.disabled && (showOptions || Boolean(explicit));
	const focusedMention =
		selection &&
		mentions.find(
			(mention) => selection.start < mention.to && selection.end > mention.from,
		);

	function updateSelection(element: HTMLTextAreaElement) {
		setSelection({ start: element.selectionStart, end: element.selectionEnd });
	}

	function link(target: MentionTarget) {
		if (!query) return;
		const next = addInlineMention(value, query, target, explicit?.label);
		const caret = plainMentionText(next).length - (text.length - query.to);
		onValueChange(next);
		setExplicit(undefined);
		setDismissed(true);
		requestAnimationFrame(() => {
			input.current?.focus();
			input.current?.setSelectionRange(caret, caret);
		});
	}

	function handleKeys(event: KeyboardEvent<HTMLElement>) {
		if (event.nativeEvent.isComposing || !showPanel) return;
		if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation();
			setDismissed(true);
			setExplicit(undefined);
			input.current?.focus();
		}
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			if (
				!showOptions ||
				(event.currentTarget === input.current && !query?.explicit)
			)
				return;
			event.preventDefault();
			setHighlight(
				(index) =>
					(index + options.length + (event.key === "ArrowDown" ? 1 : -1)) %
					options.length,
			);
		}
		if (
			event.key === "Enter" &&
			activeOption &&
			(query?.explicit || event.altKey)
		) {
			event.preventDefault();
			link(activeOption);
		}
	}

	return (
		<fieldset
			className="relative min-w-0"
			onBlur={(event) => {
				if (!event.currentTarget.contains(event.relatedTarget)) {
					setSelection(null);
					setExplicit(undefined);
					setDismissed(true);
				}
			}}
		>
			<Textarea
				{...props}
				ref={(element) => {
					input.current = element;
					if (typeof ref === "function") ref(element);
					else if (ref) ref.current = element;
				}}
				value={text}
				aria-controls={showPanel ? resultsId : undefined}
				onFocus={(event) => {
					updateSelection(event.currentTarget);
					props.onFocus?.(event);
				}}
				onBlur={props.onBlur}
				onSelect={(event) => {
					updateSelection(event.currentTarget);
					props.onSelect?.(event);
				}}
				onKeyDown={(event) => {
					handleKeys(event);
					if (!event.defaultPrevented) props.onKeyDown?.(event);
				}}
				onChange={(event) => {
					onValueChange(editInlineMentions(value, event.currentTarget.value));
					setDismissed(false);
					setHighlight(0);
					updateSelection(event.currentTarget);
				}}
			/>
			{selection &&
				selection.start !== selection.end &&
				!explicit &&
				!props.disabled && (
					<button
						type="button"
						className="inline-flex min-h-11 items-center gap-2 text-sm text-primary focus-visible:ring-2"
						onMouseDown={(event) => event.preventDefault()}
						onClick={() => {
							setExplicit({
								...selection,
								label: text.slice(selection.start, selection.end),
							});
							setLookup("");
							setDismissed(false);
							setHighlight(0);
							requestAnimationFrame(() => searchBox.current?.focus());
						}}
					>
						<Link2 size={16} /> Vincular seleção
					</button>
				)}
			{focusedMention && !explicit && !props.disabled && (
				<button
					type="button"
					className="ml-2 inline-flex min-h-11 items-center rounded px-1 text-sm text-muted-foreground focus-visible:ring-2"
					onMouseDown={(event) => event.preventDefault()}
					onClick={() => {
						onValueChange(removeInlineMention(value, focusedMention.from));
						setDismissed(true);
						input.current?.focus();
					}}
				>
					Remover vínculo
				</button>
			)}
			{showPanel && (
				<div
					id={resultsId}
					className="mt-1 rounded-lg border border-border/70 bg-card-elevated p-1 shadow-md"
				>
					{explicit && (
						<Input
							ref={searchBox}
							aria-label="Buscar ficha, local ou outro registro"
							placeholder="Buscar ficha, local, cena..."
							className="min-h-11"
							value={lookup}
							onChange={(event) => {
								setLookup(event.target.value);
								setHighlight(0);
							}}
							onKeyDown={handleKeys}
						/>
					)}
					{options.map((target) => (
						<button
							key={`${target.kind}:${target.id}`}
							type="button"
							className={`flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-primary/15 focus-visible:ring-2 ${target === activeOption && query?.explicit ? "bg-primary/10" : ""}`}
							onMouseDown={(event) => event.preventDefault()}
							onClick={() => link(target)}
						>
							<Link2 size={15} className="shrink-0 text-primary" />
							<span className="min-w-0 flex-1 truncate font-medium">
								{target.name}
							</span>
							<span className="shrink-0 text-xs text-muted-foreground">
								{target.kind === "scene"
									? "Cena do VTT"
									: ENTITY_KIND_LABELS[target.kind]}
							</span>
						</button>
					))}
					{!showOptions && (
						<p className="px-3 py-2 text-sm text-muted-foreground">
							Nenhum registro encontrado.
						</p>
					)}
				</div>
			)}
		</fieldset>
	);
}

export function MentionFormTextarea<T extends FieldValues>({
	control,
	name,
	...props
}: Omit<MentionTextareaProps, "value" | "onValueChange" | "name"> & {
	control: Control<T>;
	name: FieldPath<T>;
}) {
	const { field } = useController({ control, name });
	return (
		<MentionTextarea
			{...props}
			name={field.name}
			ref={field.ref}
			value={typeof field.value === "string" ? field.value : ""}
			onBlur={field.onBlur}
			onValueChange={field.onChange}
		/>
	);
}

export function MentionedText({ value }: { value: string }) {
	return getInlineMentions(value).length ? (
		<ResolvedMentionText value={value} />
	) : (
		value
	);
}

function ResolvedMentionText({ value }: { value: string }) {
	const mentions = getInlineMentions(value);
	const catalog = useMentionCatalog(
		mentions.some(({ kind }) => kind === "scene"),
	);
	const text = plainMentionText(value);
	let cursor = 0;
	const parts = mentions.map(({ from, to, kind, id, label }) => {
		const before = text.slice(cursor, from);
		cursor = to;
		const target = catalog.find((item) => item.kind === kind && item.id === id);
		return (
			<span key={from}>
				{before}
				{target ? (
					<a
						href={target.path}
						className="rounded text-primary underline decoration-primary/50 underline-offset-2 focus-visible:ring-2"
						title={target.name}
					>
						{label}
					</a>
				) : (
					label
				)}
			</span>
		);
	});
	return (
		<>
			{parts}
			{text.slice(cursor)}
		</>
	);
}
