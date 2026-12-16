import { ArrowLeft, GraduationCap, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/** Um passo do guia. O alvo é sempre algo real da cena. */
export type StudioLessonStep = {
	id: string;
	title: string;
	text: string;
	goal:
		| { kind: "walk"; at: readonly [col: number, row: number] }
		| { kind: "discovery"; label: string }
		| { kind: "passage"; id: string };
};

export const lessonKey = (step: StudioLessonStep) =>
	step.goal.kind === "walk"
		? "walk"
		: step.goal.kind === "discovery"
			? `discovery:${step.goal.label}`
			: `passage:${step.goal.id}`;

const storageKey = (id: string) => `arkhiveon-guia-v1:${id}`;

// Navegador sem armazenamento mostra o guia de novo, o que não faz mal.
export function readLessonSeen(id: string) {
	try {
		return localStorage.getItem(storageKey(id)) === "visto";
	} catch {
		return false;
	}
}

function rememberLesson(id: string) {
	try {
		localStorage.setItem(storageKey(id), "visto");
	} catch {
		/* vale só para esta visita */
	}
}

export function useStudioLesson(
	lesson: { id: string; steps: readonly StudioLessonStep[] } | undefined,
	saved: ReadonlySet<string> | undefined,
) {
	const [done, setDone] = useState<ReadonlySet<string>>(
		() => saved ?? new Set(),
	);
	const [open, setOpen] = useState(() =>
		Boolean(lesson && (saved?.size || !readLessonSeen(lesson.id))),
	);
	const [reviewing, setReviewing] = useState<number | null>(null);
	const steps = lesson?.steps ?? [];
	const next = steps.findIndex((step) => !done.has(lessonKey(step)));
	const finished = steps.length > 0 && next === -1;
	const index = reviewing ?? (finished ? steps.length : next);

	return {
		available: steps.length > 0,
		open: open && steps.length > 0,
		done,
		index,
		total: steps.length,
		finished: finished && reviewing === null,
		step: steps[index],
		complete(key: string) {
			if (!steps.some((step) => lessonKey(step) === key)) return;
			setReviewing(null);
			setDone((current) =>
				current.has(key) ? current : new Set(current).add(key),
			);
		},
		skip() {
			const step = steps[index];
			setReviewing(null);
			if (step) setDone((current) => new Set(current).add(lessonKey(step)));
		},
		back() {
			setReviewing(Math.max(0, index - 1));
		},
		close() {
			if (lesson) rememberLesson(lesson.id);
			setOpen(false);
		},
		resume() {
			setOpen(true);
		},
		restart() {
			setDone(new Set());
			setReviewing(null);
			setOpen(true);
		},
	};
}

export function StudioLessonCard({
	lesson,
	onShow,
}: {
	lesson: ReturnType<typeof useStudioLesson>;
	/** Leva a câmera até o alvo do passo, quando ele está nesta cena. */
	onShow?: () => void;
}) {
	if (!lesson.available) return null;
	if (!lesson.open)
		return (
			<Button
				type="button"
				size="touch"
				variant="ghost"
				className="text-muted-foreground"
				onClick={lesson.finished ? lesson.restart : lesson.resume}
			>
				<GraduationCap aria-hidden="true" />
				{lesson.finished ? "Repetir o guia" : "Retomar o guia"}
			</Button>
		);
	const { step, index, total, finished } = lesson;
	return (
		<section
			aria-label="Guia da primeira partida"
			className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-primary/40 bg-card-elevated px-4 py-3"
		>
			<div aria-live="polite" className="min-w-0 flex-1 basis-64">
				<p className="text-xs tabular-nums text-muted-foreground">
					{finished ? "Guia concluído" : `Passo ${index + 1} de ${total}`}
				</p>
				<h4 className="font-semibold">
					{finished ? "Agora a história é sua" : step?.title}
				</h4>
				<p className="text-sm leading-relaxed text-muted-foreground">
					{finished
						? "Converse, investigue e escolha o caminho. Se um teste falhar, sempre há outro jeito."
						: step?.text}
				</p>
			</div>
			<div className="flex flex-wrap items-center gap-1">
				{finished ? (
					<Button type="button" size="touch" onClick={lesson.close}>
						Continuar jogando
					</Button>
				) : (
					<>
						{index > 0 && (
							<Button
								type="button"
								size="icon-touch"
								variant="ghost"
								aria-label="Passo anterior"
								onClick={lesson.back}
							>
								<ArrowLeft aria-hidden="true" />
							</Button>
						)}
						{onShow && (
							<Button
								type="button"
								size="touch"
								variant="outline"
								onClick={onShow}
							>
								Ver no mapa
							</Button>
						)}
						<Button
							type="button"
							size="touch"
							variant="ghost"
							onClick={lesson.skip}
						>
							Pular
						</Button>
						<Button
							type="button"
							size="icon-touch"
							variant="ghost"
							aria-label="Sair do guia"
							onClick={lesson.close}
						>
							<X aria-hidden="true" />
						</Button>
					</>
				)}
			</div>
		</section>
	);
}
