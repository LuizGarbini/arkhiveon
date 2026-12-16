import { useNavigate } from "@tanstack/react-router";
import { CheckCircle2, TriangleAlert } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
	SelectContent,
	SelectItem,
	SelectRoot,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/lib/auth";
import { countedRecords, importPlaces } from "@/lib/portable/destination";
import { describeCounts } from "@/lib/portable/format";
import { imagesToUpload, UPLOAD_INTERVAL_MS } from "@/lib/portable/import";
import {
	IMPORT_UNAVAILABLE_NOTE,
	useImportSession,
} from "@/lib/portable/import-session";
import type { CampaignPack } from "@/lib/portable/read";
import {
	formatStorageBytes,
	storageLimit,
} from "@/lib/storage/storage-context";
import { useRPGStore } from "@/lib/store";
import { FREE_CREATION_LIMIT } from "@/lib/store/sync-slice";
import { OmittedList } from "./portable-progress";

const NEW_WORLD = "novo";

function duration(images: number) {
	const seconds = Math.ceil((images * UPLOAD_INTERVAL_MS) / 1000);
	return seconds < 60
		? "menos de 1 minuto"
		: `cerca de ${Math.ceil(seconds / 60)} min`;
}

function Review({ pack }: { pack: CampaignPack }) {
	const titleId = useId();
	const worldLabelId = useId();
	const imagesId = useId();
	const { user, plan, planStatus, reloadPlan, storageUsedBytes } = useAuth();
	const worlds = useRPGStore((state) => state.worlds);
	const campaigns = useRPGStore((state) => state.campaigns);
	const imports = useImportSession((state) => state.imports);
	const importsError = useImportSession((state) => state.importsError);
	const refresh = useImportSession((state) => state.refresh);
	const ownedRecords = useImportSession((state) => state.ownedRecords);
	const start = useImportSession((state) => state.start);
	const reset = useImportSession((state) => state.reset);

	const places = useMemo(
		() => importPlaces(plan, user?.id, worlds, campaigns),
		[plan, user?.id, worlds, campaigns],
	);
	const images = useMemo(() => imagesToUpload(pack), [pack]);
	const imageBytes = images.reduce((sum, { blob }) => sum + blob.size, 0);
	const freeBytes = Math.max(0, storageLimit(plan) - storageUsedBytes);
	const imagesFit = imageBytes <= freeBytes;

	const [title, setTitle] = useState(pack.content.campaign.name);
	const [place, setPlace] = useState<string | null>(null);
	const [wantsImages, setWantsImages] = useState(true);
	const chosen =
		place ?? (places.newWorld ? NEW_WORLD : (places.worlds[0]?.id ?? null));
	const withImages = wantsImages && imagesFit && images.length > 0;

	const previous = imports?.find(
		({ pack_sha256, status }) =>
			pack_sha256 === pack.manifest.content.sha256 && status !== "undone",
	);
	const resuming = previous?.status === "running" ? previous : null;

	const records = countedRecords(pack.counts);
	const checking =
		planStatus === "loading" || (imports === undefined && !importsError);
	const blocked =
		imports === null
			? IMPORT_UNAVAILABLE_NOTE
			: planStatus === "error"
				? "Não deu para confirmar o seu plano e o espaço livre."
				: resuming || checking
					? null
					: plan === "free" && ownedRecords + records > FREE_CREATION_LIMIT
						? `O arquivo tem ${records} registros e o plano gratuito vai até ${FREE_CREATION_LIMIT}${ownedRecords ? ` (você já usa ${ownedRecords})` : ""}. Com o Pro, ele entra inteiro.`
						: !chosen
							? "Seu plano não tem lugar para mais uma campanha. Exclua uma campanha ou assine o Pro."
							: null;
	const worldName = (id: string | null) =>
		id === NEW_WORLD
			? `Criar o mundo “${pack.content.world.name}”`
			: worlds.find((world) => world.id === id)?.name;

	function handleStart() {
		if (resuming) {
			void start({ title: resuming.title, withImages: true }, resuming.id);
			return;
		}
		if (!chosen || !title.trim()) return;
		void start({
			title: title.trim(),
			withImages,
			worldId: chosen === NEW_WORLD ? undefined : chosen,
		});
	}

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				handleStart();
			}}
			className="flex flex-col gap-4"
		>
			<section className="space-y-2">
				<h3 className="break-words font-display text-base font-bold text-foreground">
					{pack.content.campaign.name}
				</h3>
				<p className="text-[13px] text-muted-foreground">
					Exportada em{" "}
					{new Date(pack.manifest.exportedAt).toLocaleDateString("pt-BR")}
				</p>
				<ul className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-xl border border-border/70 bg-background/45 p-3 text-[13px]">
					{describeCounts(pack.counts).map(({ name, total, label }) => (
						<li key={name} className="text-muted-foreground">
							<span className="font-semibold tabular-nums text-foreground">
								{total.toLocaleString("pt-BR")}
							</span>{" "}
							{label}
						</li>
					))}
				</ul>
			</section>

			{pack.warnings.length ? (
				<section className="rounded-xl border border-primary/30 bg-primary/8 p-3 text-[13px] leading-relaxed">
					<h3 className="flex items-center gap-2 font-semibold text-foreground">
						<TriangleAlert aria-hidden className="size-4 text-primary" />
						Antes de importar
					</h3>
					<ul className="mt-1.5 list-disc space-y-1 pl-4 text-foreground">
						{pack.warnings.map((warning) => (
							<li key={warning}>{warning}</li>
						))}
					</ul>
				</section>
			) : null}
			<OmittedList items={pack.manifest.omitted} />

			{resuming ? (
				<p className="rounded-xl border border-primary/30 bg-primary/8 p-3 text-[13px] leading-relaxed text-foreground">
					Este arquivo já começou a entrar como “{resuming.title}” e parou no
					meio. Ao continuar, só entra o que falta.
				</p>
			) : (
				<>
					{previous ? (
						<p className="text-[13px] leading-relaxed text-muted-foreground">
							Você já importou este arquivo como “{previous.title}”. Importar de
							novo cria outra cópia.
						</p>
					) : null}
					<div className="space-y-2">
						<label
							htmlFor={titleId}
							className="text-[13px] font-semibold text-foreground"
						>
							Nome da campanha
						</label>
						<Input
							id={titleId}
							value={title}
							maxLength={100}
							onChange={(event) => setTitle(event.target.value)}
						/>
					</div>
					{chosen ? (
						<div className="space-y-2">
							<span
								id={worldLabelId}
								className="text-[13px] font-semibold text-foreground"
							>
								Mundo
							</span>
							<SelectRoot<string>
								modal={false}
								value={chosen}
								onValueChange={(next) => next && setPlace(next)}
							>
								<SelectTrigger
									aria-labelledby={worldLabelId}
									className="min-h-[44px]"
								>
									<SelectValue>
										{(value: string | null) => worldName(value)}
									</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{places.newWorld ? (
										<SelectItem value={NEW_WORLD}>
											{worldName(NEW_WORLD)}
										</SelectItem>
									) : null}
									{places.worlds.map((world) => (
										<SelectItem key={world.id} value={world.id}>
											{world.name}
										</SelectItem>
									))}
								</SelectContent>
							</SelectRoot>
							{chosen !== NEW_WORLD ? (
								<p className="text-[13px] leading-relaxed text-muted-foreground">
									O grimório fica só nesta campanha
									{pack.counts.factions
										? ", mas as facções aparecem para todas as campanhas do mundo."
										: "."}
								</p>
							) : null}
						</div>
					) : null}
					{images.length ? (
						<label
							htmlFor={imagesId}
							className="flex min-h-[44px] cursor-pointer items-start gap-3 py-1.5"
						>
							<Checkbox
								id={imagesId}
								checked={withImages}
								disabled={!imagesFit}
								onCheckedChange={setWantsImages}
								className="mt-0.5 size-5"
							/>
							<span className="text-[13px] leading-relaxed">
								<span className="block font-semibold text-foreground">
									Trazer as imagens ({images.length},{" "}
									{formatStorageBytes(imageBytes)})
								</span>
								<span className="block text-muted-foreground">
									{imagesFit
										? `Leva ${duration(images.length)}. Sem elas, mapas e retratos ficam vazios.`
										: `Você tem ${formatStorageBytes(freeBytes)} livres. A campanha entra sem mapas e retratos.`}
								</span>
							</span>
						</label>
					) : null}
				</>
			)}

			{blocked ? (
				<p
					role="alert"
					className="rounded-xl border border-destructive/35 bg-destructive/10 p-3 text-[13px] leading-relaxed text-foreground"
				>
					{blocked}
				</p>
			) : null}
			{importsError ? (
				<p role="alert" className="text-[13px] text-destructive">
					Sem conexão com o servidor. Tente de novo antes de importar.
				</p>
			) : null}
			<div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
				<Button type="button" variant="ghost" size="touch" onClick={reset}>
					Escolher outro arquivo
				</Button>
				{planStatus === "error" || importsError ? (
					<Button
						type="button"
						size="touch"
						onClick={() => {
							if (planStatus === "error") reloadPlan();
							void refresh();
						}}
					>
						Tentar de novo
					</Button>
				) : (
					<Button
						type="submit"
						size="touch"
						disabled={
							Boolean(blocked) || checking || (!resuming && !title.trim())
						}
					>
						{resuming ? "Continuar importação" : "Importar campanha"}
					</Button>
				)}
			</div>
		</form>
	);
}

function Done() {
	const navigate = useNavigate();
	const record = useImportSession((state) => state.record);
	const error = useImportSession((state) => state.error);
	const hide = useImportSession((state) => state.hide);
	const switchCampaign = useRPGStore((state) => state.switchCampaign);
	const listed = useRPGStore((state) =>
		state.campaigns.some(({ id }) => id === record?.campaign_id),
	);
	if (!record) return null;
	return (
		<>
			<output className="flex items-start gap-3 text-[13px] leading-relaxed">
				<CheckCircle2 aria-hidden className="size-5 shrink-0 text-primary" />
				<span>
					<span className="block text-[14px] font-semibold text-foreground">
						“{record.title}” está pronta
					</span>
					<span className="block text-muted-foreground">
						Só você tem acesso, e os personagens estão na sua conta. Para jogar,
						convide o grupo e dê a cada pessoa o controle do token dela.
					</span>
				</span>
			</output>
			{error ? (
				<p role="alert" className="text-[13px] font-medium text-destructive">
					{error}
				</p>
			) : null}
			<div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
				<Button type="button" variant="ghost" size="touch" onClick={hide}>
					Fechar
				</Button>
				<Button
					type="button"
					size="touch"
					disabled={!listed}
					onClick={() => {
						hide();
						void switchCampaign(record.campaign_id);
						void navigate({ to: "/dashboard" });
					}}
				>
					Abrir campanha
				</Button>
			</div>
		</>
	);
}

export default function ImportReview() {
	const step = useImportSession((state) => state.step);
	const pack = useImportSession((state) => state.pack);
	return step === "done" ? <Done /> : pack ? <Review pack={pack} /> : null;
}
