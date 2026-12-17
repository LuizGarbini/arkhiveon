import { FileUp, TriangleAlert } from "lucide-react";
import { lazy, Suspense, useState } from "react";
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
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	IMPORT_UNAVAILABLE_NOTE,
	useImportSession,
} from "@/lib/portable/import-session";
import { PortableProgress } from "./portable-progress";

// A prévia usa o formato inteiro (zod, tabelas): só carrega com um arquivo.
const ImportReview = lazy(() => import("./import-review"));

const STAGES = {
	start: "Criando a campanha",
	images: "Enviando as imagens",
	records: "Gravando os registros",
	finish: "Conferindo o que entrou",
};

function FilePicker({ label }: { label: string }) {
	const chooseFile = useImportSession((state) => state.chooseFile);
	const [over, setOver] = useState(false);
	return (
		<label
			onDragOver={(event) => {
				event.preventDefault();
				setOver(true);
			}}
			onDragLeave={() => setOver(false)}
			onDrop={(event) => {
				event.preventDefault();
				setOver(false);
				const [file] = event.dataTransfer.files;
				if (file) void chooseFile(file);
			}}
			className={`flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-center transition-colors focus-within:ring-2 focus-within:ring-primary/50 hover:border-primary/45 hover:bg-primary/8 ${
				over ? "border-primary bg-primary/10" : "border-border bg-card/55"
			}`}
		>
			<FileUp aria-hidden className="size-5 text-primary" />
			<span className="text-[14px] font-semibold text-foreground">{label}</span>
			<span className="text-[13px] text-muted-foreground">
				Termina em .arkhiveon
			</span>
			{/* Sem `accept`: o iOS esconde extensões que não conhece. */}
			<input
				type="file"
				className="sr-only"
				onChange={(event) => {
					const file = event.target.files?.[0];
					event.target.value = "";
					if (file) void chooseFile(file);
				}}
			/>
		</label>
	);
}

function UndoButton({
	importId,
	title,
	cleanup = false,
}: {
	importId: string;
	title: string;
	/** Só faltam as imagens: os registros já saíram. */
	cleanup?: boolean;
}) {
	const undo = useImportSession((state) => state.undo);
	const [asking, setAsking] = useState(false);
	return (
		<>
			<Button
				type="button"
				variant="outline"
				size="touch"
				className="shrink-0"
				onClick={() => (cleanup ? void undo(importId) : setAsking(true))}
			>
				{cleanup ? "Terminar" : "Desfazer"}
			</Button>
			<AlertDialog open={asking} onOpenChange={setAsking}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Desfazer a importação?</AlertDialogTitle>
						<AlertDialogDescription>
							“{title}” será apagada, com as imagens e tudo o que você mudou
							nela depois. Não dá para recuperar. Suas outras campanhas e o
							arquivo continuam como estão.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel className="min-h-[44px]">
							Manter campanha
						</AlertDialogCancel>
						<Button
							type="button"
							variant="destructive"
							size="touch"
							onClick={() => {
								setAsking(false);
								void undo(importId);
							}}
						>
							Apagar campanha
						</Button>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}

function Choose() {
	const issues = useImportSession((state) => state.issues);
	const fileName = useImportSession((state) => state.fileName);
	const error = useImportSession((state) => state.error);
	const imports = useImportSession((state) => state.imports);
	const importsError = useImportSession((state) => state.importsError);
	const refresh = useImportSession((state) => state.refresh);
	return (
		<>
			{imports === null ? (
				<p className="rounded-xl border border-border/70 bg-background/45 p-3 text-[13px] leading-relaxed text-foreground">
					{IMPORT_UNAVAILABLE_NOTE}
				</p>
			) : null}
			{issues.length ? (
				<div
					role="alert"
					className="space-y-2 rounded-xl border border-destructive/35 bg-destructive/10 p-3 text-[13px] leading-relaxed"
				>
					<p className="break-words font-semibold text-foreground">
						Não dá para importar {fileName}
					</p>
					<ul className="list-disc space-y-1 pl-4 text-foreground">
						{issues.map((issue) => (
							<li key={issue} className="break-words">
								{issue}
							</li>
						))}
					</ul>
					<p className="text-muted-foreground">Nada foi gravado.</p>
				</div>
			) : null}
			<FilePicker
				label={issues.length ? "Escolher outro arquivo" : "Escolher o arquivo"}
			/>
			{error ? (
				<p role="alert" className="text-[13px] font-medium text-destructive">
					{error}
				</p>
			) : null}
			{importsError ? (
				<div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted-foreground">
					Não foi possível ver as importações anteriores.
					<Button
						type="button"
						variant="outline"
						size="touch"
						onClick={() => void refresh()}
					>
						Tentar de novo
					</Button>
				</div>
			) : null}
			{imports?.length ? (
				<section className="space-y-2">
					<h3 className="text-[13px] font-semibold text-foreground">
						Importações anteriores
					</h3>
					<ul className="divide-y divide-border/40 rounded-xl border border-border/70">
						{imports.map(({ id, title, status, created_at }) => (
							<li
								key={id}
								className="flex items-center justify-between gap-3 p-3"
							>
								<div className="min-w-0 text-[13px]">
									<p className="truncate font-medium text-foreground">
										{title}
									</p>
									<p className="text-muted-foreground">
										{status === "running"
											? "Parou no meio. Escolha o mesmo arquivo para continuar."
											: status === "undone"
												? "Desfeita. Falta apagar imagens."
												: `Concluída em ${new Date(created_at).toLocaleDateString("pt-BR")}`}
									</p>
								</div>
								<UndoButton
									importId={id}
									title={title}
									cleanup={status === "undone"}
								/>
							</li>
						))}
					</ul>
				</section>
			) : null}
		</>
	);
}

function Running() {
	const progress = useImportSession((state) => state.progress);
	const cancel = useImportSession((state) => state.cancel);
	const { stage, done, total } = progress ?? {
		stage: "start" as const,
		done: 0,
		total: 1,
	};
	return (
		<>
			<PortableProgress label={STAGES[stage]} done={done} total={total} />
			<p className="text-[13px] leading-relaxed text-muted-foreground">
				{stage === "images"
					? "O servidor recebe uma imagem a cada 5 segundos. Pode fechar esta janela e usar o app, mas deixe a aba aberta."
					: "Pode fechar esta janela, mas deixe a aba do navegador aberta."}
			</p>
			<Button
				type="button"
				variant="outline"
				size="touch"
				className="sm:self-end"
				onClick={cancel}
			>
				Parar
			</Button>
		</>
	);
}

function Paused() {
	const error = useImportSession((state) => state.error);
	const importId = useImportSession((state) => state.importId);
	const destination = useImportSession((state) => state.destination);
	const imports = useImportSession((state) => state.imports);
	const start = useImportSession((state) => state.start);
	const reset = useImportSession((state) => state.reset);
	// Parou antes de criar a campanha: não há cópia para continuar nem apagar.
	const nothing = imports && !imports.some(({ id }) => id === importId);
	return (
		<>
			<div
				role="alert"
				className="space-y-1.5 rounded-xl border border-border/70 bg-background/45 p-3 text-[13px] leading-relaxed"
			>
				<p className="flex items-center gap-2 font-semibold text-foreground">
					<TriangleAlert aria-hidden className="size-4 text-primary" />
					{nothing ? "Nada foi gravado" : "A campanha está incompleta"}
				</p>
				{error ? <p className="text-foreground">{error}</p> : null}
				{nothing ? null : (
					<p className="text-muted-foreground">
						Ela aparece na sua lista como “{destination?.title} (importando)”.
						Continue de onde parou ou desfaça para apagar o que entrou.
					</p>
				)}
			</div>
			<div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
				{nothing ? (
					<Button type="button" variant="outline" size="touch" onClick={reset}>
						Escolher outro arquivo
					</Button>
				) : importId ? (
					<UndoButton importId={importId} title={destination?.title ?? ""} />
				) : null}
				{destination && importId ? (
					<Button
						type="button"
						size="touch"
						onClick={() => void start(destination, importId)}
					>
						{nothing ? "Tentar de novo" : "Continuar"}
					</Button>
				) : null}
			</div>
		</>
	);
}

export function CampaignImportDialog() {
	const open = useImportSession((state) => state.open);
	const step = useImportSession((state) => state.step);
	const fileName = useImportSession((state) => state.fileName);
	const hide = useImportSession((state) => state.hide);
	const show = useImportSession((state) => state.show);
	const waiting =
		step === "checking"
			? `Conferindo ${fileName}…`
			: step === "undoing"
				? "Apagando a cópia…"
				: null;
	return (
		<Dialog open={open} onOpenChange={(next) => (next ? show() : hide())}>
			<DialogContent
				closeButtonSize="icon-touch"
				className="flex max-h-[calc(100dvh-2rem)] flex-col gap-4 overflow-hidden p-4 sm:max-w-lg sm:p-6"
			>
				<DialogHeader className="shrink-0 pr-11">
					<DialogTitle className="font-display text-lg font-bold">
						Importar campanha
					</DialogTitle>
					<DialogDescription className="text-[13px] leading-relaxed">
						{step === "choose" || step === "checking" || step === "review"
							? "Ela entra como uma campanha nova, só sua. Nada é gravado antes de você conferir."
							: "Suas outras campanhas continuam como estão."}
					</DialogDescription>
				</DialogHeader>
				<div className="-m-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-1">
					{waiting ? (
						<output className="py-8 text-center text-[13px] text-muted-foreground">
							{waiting}
						</output>
					) : step === "choose" ? (
						<Choose />
					) : step === "running" ? (
						<Running />
					) : step === "paused" ? (
						<Paused />
					) : (
						<Suspense fallback={null}>
							<ImportReview />
						</Suspense>
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
