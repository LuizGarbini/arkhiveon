import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@/components/ui/dialog";
import type { AdventureEnding } from "./studio-adventure-story";

export function StudioEndingDialog({
	ending,
	open,
	onClose,
	onLeave,
	finalFocus,
}: {
	ending: AdventureEnding;
	open: boolean;
	onClose: () => void;
	onLeave?: () => void;
	finalFocus?: ComponentProps<typeof DialogContent>["finalFocus"];
}) {
	return (
		<Dialog open={open} onOpenChange={(next) => !next && onClose()}>
			{open && (
				<DialogContent
					closeButtonSize="icon-touch"
					finalFocus={finalFocus}
					className="max-h-[calc(100dvh-1.5rem)] max-w-[min(34rem,calc(100vw-1.5rem))] gap-5 overflow-y-auto overscroll-contain p-6 sm:max-w-[34rem] sm:p-8"
				>
					<header className="space-y-2 pr-10">
						<DialogDescription>Desfecho da aventura</DialogDescription>
						<DialogTitle className="text-balance font-display text-2xl leading-tight sm:text-3xl">
							{ending.title}
						</DialogTitle>
					</header>
					<div className="space-y-3 text-pretty text-base leading-relaxed">
						{ending.text.split("\n\n").map((paragraph) => (
							<p key={paragraph}>{paragraph}</p>
						))}
					</div>
					<div className="flex flex-wrap justify-end gap-2">
						{onLeave && (
							<Button
								type="button"
								size="touch"
								variant="ghost"
								onClick={onLeave}
							>
								Voltar ao resumo
							</Button>
						)}
						<Button type="button" size="touch" onClick={onClose}>
							Continuar explorando
						</Button>
					</div>
				</DialogContent>
			)}
		</Dialog>
	);
}
