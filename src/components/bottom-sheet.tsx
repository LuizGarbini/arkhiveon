import { type PointerEvent, type ReactNode, useRef, useState } from "react";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
	runDismissSaveThen,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Arrastar para baixo além disso fecha o sheet. */
export const BOTTOM_SHEET_DRAG_CLOSE_PX = 80;
/** Um puxão rápido fecha antes disso (px por ms). */
const FLICK_SPEED = 0.45;
const FLICK_MIN_PX = 24;

/**
 * Sheet de baixo do DS (padrão aprovado no detalhe de números da ficha):
 * Dialog do DS ancorado embaixo, sem X. No padrão modal, fecha tocando fora
 * (overlay), arrastando a alça ou o título para baixo, ou com Esc. Com `modal={false}`,
 * não há overlay e o toque fora não fecha.
 */
export function BottomSheet({
	open,
	onOpenChange,
	title,
	subtitle,
	titleClassName = "font-semibold text-foreground",
	className,
	overlayClassName,
	modal = true,
	onDismissSave,
	children,
	...rest
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/**
	 * Clique fora, Esc ou arraste além do limite. O X não existe neste sheet.
	 * Se a promise rejeitar, o sheet continua aberto.
	 */
	onDismissSave?: () => void | Promise<void>;
	title: ReactNode;
	subtitle?: ReactNode;
	titleClassName?: string;
	className?: string;
	overlayClassName?: string;
	/**
	 * `false`: sem overlay, e o resto da tela continua recebendo ponteiro.
	 * O padrão continua modal.
	 */
	modal?: boolean;
	children: ReactNode;
	"aria-label"?: string;
	"data-vtt-focus-scope"?: string;
}) {
	const [dragY, setDragY] = useState(0);
	const dragStart = useRef<{ y: number; at: number } | null>(null);
	const popup = useRef<HTMLDivElement>(null);

	const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
		dragStart.current = { y: e.clientY, at: e.timeStamp };
		e.currentTarget.setPointerCapture(e.pointerId);
	};
	const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
		if (dragStart.current === null) return;
		setDragY(Math.max(0, e.clientY - dragStart.current.y));
	};
	const onPointerEnd = (e: PointerEvent<HTMLDivElement>) => {
		if (dragStart.current === null) return;
		// Num puxão rápido o último movimento pode nem ter sido desenhado.
		const moved = e.clientY - dragStart.current.y;
		const elapsed = e.timeStamp - dragStart.current.at;
		dragStart.current = null;
		const flicked =
			moved > FLICK_MIN_PX && elapsed > 0 && moved / elapsed > FLICK_SPEED;
		if (
			e.type === "pointerup" &&
			(flicked || moved > BOTTOM_SHEET_DRAG_CLOSE_PX)
		) {
			runDismissSaveThen(onDismissSave, () => onOpenChange(false));
		}
		setDragY(0);
	};

	return (
		<Dialog
			open={open}
			modal={modal}
			disablePointerDismissal={!modal}
			onDismissSave={onDismissSave}
			onOpenChange={(next) => {
				onOpenChange(next);
				if (!next) setDragY(0);
			}}
		>
			<DialogContent
				{...rest}
				ref={popup}
				// Foco no primeiro campo levantaria o teclado do telefone sem pedir.
				initialFocus={popup}
				data-sheet="bottom"
				showCloseButton={false}
				showOverlay={modal}
				overlayClassName={overlayClassName}
				style={dragY ? { transform: `translateY(${dragY}px)` } : undefined}
				className={cn(
					"top-auto bottom-0 left-0 max-h-[85dvh] max-w-full translate-x-0 translate-y-0 gap-3 overflow-y-auto rounded-b-none rounded-t-2xl px-4 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] data-open:slide-in-from-bottom-4 data-open:zoom-in-100 data-closed:zoom-out-100",
					dragY === 0 && "transition-transform duration-150",
					className,
				)}
			>
				<div
					className="-mx-4 -mt-2 min-h-[44px] cursor-grab touch-none px-4 select-none"
					onPointerDown={onPointerDown}
					onPointerMove={onPointerMove}
					onPointerUp={onPointerEnd}
					onPointerCancel={onPointerEnd}
				>
					<div
						data-testid="bottom-sheet-handle"
						className="flex h-7 items-center justify-center"
						aria-hidden="true"
					>
						<span className="h-1 w-10 rounded-full bg-muted-foreground/40" />
					</div>
					<DialogTitle className={titleClassName}>{title}</DialogTitle>
					{subtitle ? (
						<DialogDescription className="text-xs">
							{subtitle}
						</DialogDescription>
					) : null}
				</div>
				{children}
			</DialogContent>
		</Dialog>
	);
}
