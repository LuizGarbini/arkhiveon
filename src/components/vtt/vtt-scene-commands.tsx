import {
	type ReactNode,
	type Ref,
	useState,
	useSyncExternalStore,
} from "react";
import { Button } from "@/components/ui/button";
import {
	Popover,
	PopoverContent,
	PopoverTitle,
	PopoverTrigger,
} from "@/components/ui/popover";

function compactPlanQuery() {
	return window.matchMedia?.(
		"(max-width: 639px), (pointer: coarse) and (max-height: 500px)",
	);
}

function watchPlanSize(notify: () => void) {
	const query = compactPlanQuery();
	query?.addEventListener?.("change", notify);
	return () => query?.removeEventListener?.("change", notify);
}

export function useCompactSceneCommands() {
	return useSyncExternalStore(
		watchPlanSize,
		() => compactPlanQuery()?.matches ?? false,
		() => false,
	);
}

export function VTTPlanCommandSlot({
	targetRef,
}: {
	targetRef: Ref<HTMLDivElement>;
}) {
	const compact = useCompactSceneCommands();
	return compact ? <div ref={targetRef} className="contents" /> : null;
}

export function VTTSceneCommands({
	children,
	requests,
}: {
	children: ReactNode;
	requests: number;
}) {
	const [open, setOpen] = useState(false);
	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger
				render={
					<Button
						size="touch"
						variant="secondary"
						className="relative min-h-[44px] w-[44px] shrink-0 px-0 text-xs"
					/>
				}
			>
				Cena
				{requests > 0 && (
					<span className="absolute -top-1 -right-1 rounded-full bg-primary px-1.5 text-[11px] tabular-nums text-primary-foreground">
						{requests}
						<span className="sr-only">
							{requests === 1 ? " pedido de passagem" : " pedidos de passagem"}
						</span>
					</span>
				)}
			</PopoverTrigger>
			<PopoverContent
				side="right"
				align="start"
				className="vtt-dialog w-56 max-w-[calc(100vw-6rem)] max-h-[min(70dvh,var(--available-height))] overflow-y-auto overscroll-contain p-2 gap-1"
				onClick={(event) => {
					if (event.target instanceof Element && event.target.closest("button"))
						setOpen(false);
				}}
			>
				<PopoverTitle className="sr-only">Controles da cena</PopoverTitle>
				<div className="flex flex-col gap-1 [&>div]:contents [&_button]:w-full [&_button]:justify-start [&_button]:h-auto [&_button]:whitespace-normal [&_button]:text-left">
					{children}
				</div>
			</PopoverContent>
		</Popover>
	);
}
