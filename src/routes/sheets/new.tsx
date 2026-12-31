import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
	buildCharacterFormDefaults,
	CHARACTER_NAME_REQUIRED_MESSAGE,
	type CharacterFormValues,
} from "@/components/character-sheet/fields";
import {
	buildNewCharacter,
	PlayerCannotCreateSheet,
	type ReadyCharacter,
	readyCharacterValues,
	type SheetDraftStatus,
	useSheetDraftAutosave,
	WIZARD_STEPS,
	WizardCreated,
	WizardDraftPrompt,
	WizardProgressHeader,
	type WizardStep,
	WizardStepDetails,
	WizardStepEssential,
	WizardStepLayout,
	WizardStepReview,
	WizardStepSystem,
} from "@/components/character-sheet/wizard";
import type { SystemPickerSelection } from "@/components/system-picker";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { shouldShowEmptyCampaignOnboarding } from "@/lib/campaign-bootstrap";
import {
	clearSheetDraft,
	dropOtherAccountsSheetDrafts,
	readSheetDraft,
	type SheetDraft,
	type SheetDraftOwner,
	sheetDraftSignature,
} from "@/lib/sheet-draft";
import {
	cloneSheetLayout,
	createCustomSheetModule,
	createDefaultSheetLayout,
	customModuleTitleError,
	isLayoutTemplate,
	normalizeModuleOrders,
} from "@/lib/sheet-modules";
import type { CustomTemplate, RpgSystem, SheetModuleConfig } from "@/lib/store";
import { useActiveCampaignRole, useRPGStore } from "@/lib/store";
import type { CreateCharacterResult } from "@/lib/store/character-slice";
import {
	FREE_CREATION_LIMIT,
	isCreationLimitReached,
} from "@/lib/store/sync-slice";
import { SYSTEM_CONFIG } from "@/lib/systems";

export const Route = createFileRoute("/sheets/new")({
	component: NewSheetPage,
});

function scrollToTop() {
	setTimeout(() => {
		const mainEl = document.querySelector("main");
		if (mainEl) {
			mainEl.scrollTo({ top: 0, behavior: "smooth" });
		} else {
			window.scrollTo({ top: 0, behavior: "smooth" });
		}
	}, 50);
}

const EMPTY_TEMPLATES: CustomTemplate[] = [];

/** Toque duplo em "Avançar" cai no botão de criar, que surge no mesmo lugar. */
const REVIEW_GUARD_MS = 600;

function NewSheetPage() {
	const navigate = useNavigate();
	const { session } = useAuth();
	const userId = session?.user.id ?? "";
	const role = useActiveCampaignRole();
	const campaignCount = useRPGStore((state) => state.campaigns.length);
	const activeCampaignId = useRPGStore((state) => state.activeCampaignId);
	const campaignLoadStatus = useRPGStore((state) => state.campaignLoadStatus);

	useEffect(() => {
		if (
			shouldShowEmptyCampaignOnboarding({
				campaignLoadStatus,
				campaignCount,
			})
		) {
			void navigate({ to: "/dashboard" });
		}
	}, [campaignLoadStatus, campaignCount, navigate]);

	return (
		<div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
			<div className="flex items-center justify-between">
				<Link
					to="/characters"
					className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-primary"
				>
					<ArrowLeft className="h-4 w-4" />
					Voltar para Personagens
				</Link>
			</div>
			{role === "viewer" ? (
				<PlayerCannotCreateSheet />
			) : (
				// Trocar de conta ou de campanha recomeça com o rascunho certo.
				<NewSheetFlow
					key={`${userId}:${activeCampaignId ?? ""}`}
					owner={{ userId, campaignId: activeCampaignId ?? "" }}
				/>
			)}
		</div>
	);
}

/** Rascunho guardado → assistente → ficha confirmada. */
function NewSheetFlow({ owner }: { owner: SheetDraftOwner }) {
	const role = useActiveCampaignRole();
	const [stored, setStored] = useState<SheetDraft | null>(() => {
		dropOtherAccountsSheetDrafts(owner.userId);
		return readSheetDraft(owner);
	});
	const [resumed, setResumed] = useState<SheetDraft | null>(null);
	const [result, setResult] = useState<CreateCharacterResult | null>(null);
	const storedId = stored?.characterId;
	const alreadyCreated = useRPGStore((state) =>
		state.characters.some((character) => character.id === storedId),
	);

	if (result) {
		return (
			<WizardCreated
				character={result.character}
				outcome={result.outcome}
				campaignId={owner.campaignId}
				role={role}
			/>
		);
	}

	if (stored) {
		return (
			<WizardDraftPrompt
				draft={stored}
				alreadyCreated={alreadyCreated}
				onResume={() => {
					setResumed(stored);
					setStored(null);
				}}
				onDiscard={() => {
					clearSheetDraft(owner, stored.characterId);
					setStored(null);
				}}
			/>
		);
	}

	return (
		<SheetWizard
			owner={owner}
			draft={resumed}
			onCreated={(created) => {
				setResult(created);
				scrollToTop();
			}}
		/>
	);
}

function SheetWizard({
	owner,
	draft,
	onCreated,
}: {
	owner: SheetDraftOwner;
	draft: SheetDraft | null;
	onCreated: (result: CreateCharacterResult) => void;
}) {
	const navigate = useNavigate();
	const createCharacter = useRPGStore((state) => state.createCharacter);
	const limitReached = useRPGStore(isCreationLimitReached);
	const customTemplates = useRPGStore(
		(state) => state.customTemplates ?? EMPTY_TEMPLATES,
	);
	const campaignSystem = useRPGStore(
		(state) =>
			state.campaigns.find((c) => c.id === state.activeCampaignId)?.system,
	);

	const [initial] = useState(() => {
		const startSystem = campaignSystem || "dnd5e";
		const layout = createDefaultSheetLayout(startSystem);
		const values = buildCharacterFormDefaults(
			{ system: startSystem, sheetLayout: layout },
			{ forCreation: true },
		);
		return {
			// Um id por rascunho: reenviar a mesma ficha nunca cria outra.
			characterId: draft?.characterId ?? crypto.randomUUID(),
			step: WIZARD_STEPS.find((s) => s.id === draft?.step)?.id ?? "system",
			modules: draft?.modules ?? layout.modules,
			values: draft ? { ...values, ...draft.values } : values,
			pristine: sheetDraftSignature({ values, modules: layout.modules }),
		};
	});

	const [activeStep, setActiveStep] = useState<WizardStep>(initial.step);
	const [stepError, setStepError] = useState<string | null>(null);
	const [saveError, setSaveError] = useState<string | null>(null);
	const reviewOpenedAt = useRef(0);
	const [selectedLayoutTemplateId, setSelectedLayoutTemplateId] = useState<
		string | undefined
	>(draft?.layoutTemplateId);
	const [modules, setModules] = useState<SheetModuleConfig[]>(initial.modules);

	const form = useForm<CharacterFormValues>({ defaultValues: initial.values });
	const autosave = useSheetDraftAutosave({
		owner,
		form,
		pristine: initial.pristine,
		characterId: initial.characterId,
		step: activeStep,
		modules,
		layoutTemplateId: selectedLayoutTemplateId,
	});

	const {
		register,
		control,
		setValue,
		handleSubmit,
		trigger,
		formState: { errors, isSubmitting },
	} = form;

	const system = (useWatch({ control, name: "system" }) ||
		campaignSystem ||
		"dnd5e") as RpgSystem;
	const config = SYSTEM_CONFIG[system] ?? SYSTEM_CONFIG.dnd5e;

	const selectedLayoutTemplate = customTemplates.find(
		(template) => template.id === selectedLayoutTemplateId,
	);

	const handleSelectSystem = (selection: SystemPickerSelection) => {
		const nextSystem = selection.system;
		setValue("system", nextSystem, { shouldDirty: true });

		if (selection.type === "layout") {
			setSelectedLayoutTemplateId(selection.layoutTemplateId);
			const tmpl = customTemplates.find(
				(t) => t.id === selection.layoutTemplateId,
			);
			if (tmpl && isLayoutTemplate(tmpl) && tmpl.sheetLayout) {
				const cloned = cloneSheetLayout(tmpl.sheetLayout, nextSystem);
				setModules(cloned.modules);
				setValue("sheetLayout", cloned, { shouldDirty: true });
				return;
			}
		}

		setSelectedLayoutTemplateId(undefined);
		const nextConfig = SYSTEM_CONFIG[nextSystem] ?? SYSTEM_CONFIG.generic;
		const nextLayout = createDefaultSheetLayout(nextSystem, {
			showSanity: nextConfig.showSanity,
			showSpells: nextConfig.showSpells,
		});
		setModules(nextLayout.modules);
		setValue("sheetLayout", nextLayout, { shouldDirty: true });
	};

	function handlePickReady(ready: ReadyCharacter) {
		const layout = createDefaultSheetLayout("dnd5e");
		setSelectedLayoutTemplateId(undefined);
		setModules(layout.modules);
		form.reset({
			...buildCharacterFormDefaults(
				{ system: "dnd5e", sheetLayout: layout },
				{ forCreation: true },
			),
			...readyCharacterValues(ready),
		});
		setStepError(null);
		goToStep("review");
	}

	const handleAddCustomModule = (kind: "customText" | "customStats") => {
		const title = window.prompt(
			kind === "customText"
				? "Nome do novo bloco de texto:"
				: "Nome do novo bloco de stats:",
		);
		if (title === null) return;
		const titleError = customModuleTitleError(title);
		if (titleError) {
			alert(titleError);
			return;
		}
		const trimmed = title.trim();

		const nextModule = {
			...createCustomSheetModule(kind, modules.length * 10 + 100),
			title: trimmed,
		};
		const nextModules = normalizeModuleOrders([...modules, nextModule]);
		setModules(nextModules);
		setValue(
			"sheetLayout",
			{
				version: 1,
				template: system,
				modules: nextModules,
			},
			{ shouldDirty: true },
		);
	};

	function goToStep(step: WizardStep) {
		if (step === "review") reviewOpenedAt.current = Date.now();
		setSaveError(null);
		setActiveStep(step);
		scrollToTop();
	}

	async function validateStep(step: WizardStep): Promise<boolean> {
		if (step === "system") {
			return Boolean(system);
		}
		if (step === "essential") {
			const nameVal = form.getValues("characterName");
			if (!nameVal?.trim()) {
				setStepError(CHARACTER_NAME_REQUIRED_MESSAGE);
				return false;
			}
			setStepError(null);
			return trigger("characterName");
		}
		return true;
	}

	async function handleNextStep() {
		const isValid = await validateStep(activeStep);
		if (!isValid) return;

		const currentIndex = WIZARD_STEPS.findIndex((s) => s.id === activeStep);
		if (currentIndex < WIZARD_STEPS.length - 1) {
			const nextStep = WIZARD_STEPS[currentIndex + 1];
			if (nextStep) {
				setStepError(null);
				goToStep(nextStep.id);
			}
		}
	}

	function handlePrevStep() {
		setStepError(null);
		const currentIndex = WIZARD_STEPS.findIndex((s) => s.id === activeStep);
		if (currentIndex > 0) {
			const prevStep = WIZARD_STEPS[currentIndex - 1];
			if (prevStep) {
				goToStep(prevStep.id);
			}
		}
	}

	function handleStepSelect(targetStep: WizardStep) {
		if (isSubmitting) return;
		const targetIndex = WIZARD_STEPS.findIndex((s) => s.id === targetStep);
		const essentialIndex = WIZARD_STEPS.findIndex((s) => s.id === "essential");

		// If user is navigating to essential or earlier, allowed freely
		if (targetIndex > essentialIndex) {
			const nameVal = form.getValues("characterName");
			if (!nameVal?.trim()) {
				setStepError(CHARACTER_NAME_REQUIRED_MESSAGE);
				goToStep("essential");
				return;
			}
		}

		setStepError(null);
		goToStep(targetStep);
	}

	const onSubmit = async (data: CharacterFormValues) => {
		if (activeStep !== "review") return;
		if (Date.now() - reviewOpenedAt.current < REVIEW_GUARD_MS) return;
		if (!data.characterName?.trim()) {
			setStepError(CHARACTER_NAME_REQUIRED_MESSAGE);
			goToStep("essential");
			return;
		}

		setSaveError(null);
		// Antes do envio: se a resposta se perder, o rascunho já leva o mesmo id.
		autosave.saveNow();
		try {
			const result = await createCharacter(initial.characterId, {
				...buildNewCharacter(data, {
					system,
					modules,
					layoutTemplateId: selectedLayoutTemplateId,
				}),
				createdBy: owner.userId || undefined,
			});
			autosave.finish();
			onCreated(result);
		} catch (error) {
			setSaveError(
				error instanceof Error ? error.message : "A ficha não foi salva.",
			);
		}
	};

	const isLastStep = activeStep === "review";

	return (
		<>
			<WizardProgressHeader
				activeStep={activeStep}
				onSelectStep={handleStepSelect}
				stepError={stepError}
			/>

			{limitReached && !saveError && (
				<output className="block rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm leading-relaxed text-foreground">
					<p className="font-semibold">
						O limite de {FREE_CREATION_LIMIT} registros do plano gratuito foi
						atingido.
					</p>
					<p className="mt-1 text-muted-foreground">
						Você pode montar a ficha, mas ela só será salva com o plano Pro ou
						depois de liberar espaço.{" "}
						<Link
							to="/billing"
							className="font-medium text-primary underline-offset-4 hover:underline"
						>
							Ver planos
						</Link>
					</p>
				</output>
			)}

			{/* Step Body */}
			<form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
				<div className="rounded-2xl border border-border/70 bg-card p-6 sm:p-8 shadow-sm">
					{activeStep === "system" && (
						<WizardStepSystem
							system={system}
							selectedLayoutTemplateId={selectedLayoutTemplateId}
							onSelectSystem={handleSelectSystem}
							onPickReady={handlePickReady}
							replacesSheet={Boolean(form.getValues("characterName")?.trim())}
							onImportSuccess={(characterId) => {
								void navigate({
									to: "/sheets/$characterId",
									params: { characterId },
								});
							}}
						/>
					)}

					{activeStep === "essential" && (
						<WizardStepEssential
							register={register}
							control={control}
							setValue={setValue}
							system={system}
							errors={errors}
						/>
					)}

					{activeStep === "layout" && (
						<WizardStepLayout
							system={system}
							modules={modules}
							onChangeModules={setModules}
							onAddCustomModule={handleAddCustomModule}
						/>
					)}

					{activeStep === "details" && (
						<WizardStepDetails
							register={register}
							control={control}
							setValue={setValue}
							config={config}
							errors={errors}
						/>
					)}

					{activeStep === "review" && (
						<WizardStepReview
							config={config}
							values={form.getValues()}
							modules={modules}
							selectedTemplateName={selectedLayoutTemplate?.name}
							onBackToDetails={() => goToStep("details")}
						/>
					)}
				</div>

				{saveError && (
					<div
						role="alert"
						className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm leading-relaxed text-foreground"
					>
						<p className="font-semibold">{saveError}</p>
						<p className="mt-1 text-muted-foreground">
							O que você preencheu continua aqui. Pode tentar de novo: o envio
							repetido não cria outra ficha.
						</p>
					</div>
				)}

				{/* Bottom Navigation Buttons (Accessible touch targets >= 44px) */}
				<div className="flex items-center justify-between gap-3 border-t border-border/50 pt-4">
					<Button
						type="button"
						variant="outline"
						onClick={handlePrevStep}
						disabled={activeStep === "system" || isSubmitting}
						className="min-h-[44px] gap-2 cursor-pointer"
					>
						<ArrowLeft className="h-4 w-4" />
						Voltar
					</Button>

					{isLastStep ? (
						<Button
							type="submit"
							disabled={isSubmitting}
							className="min-h-[44px] gap-2 bg-primary text-white font-bold px-6 shadow-md shadow-primary/20 cursor-pointer"
						>
							{isSubmitting ? (
								"Salvando ficha..."
							) : (
								<>
									<Check className="h-4 w-4" />
									{saveError ? "Tentar de novo" : "Criar ficha"}
								</>
							)}
						</Button>
					) : (
						<Button
							type="button"
							onClick={handleNextStep}
							className="min-h-[44px] gap-2 bg-primary text-white font-bold px-6 cursor-pointer"
						>
							Avançar
							<ArrowRight className="h-4 w-4" />
						</Button>
					)}
				</div>
				<DraftStatus status={autosave.status} />
			</form>
		</>
	);
}

function DraftStatus({ status }: { status: SheetDraftStatus }) {
	return (
		<p
			aria-live="polite"
			className="min-h-5 text-center text-xs text-muted-foreground sm:text-right"
		>
			{status === "saved" &&
				"Rascunho guardado neste aparelho. Pode sair e continuar depois."}
			{status === "failed" &&
				"Não deu para guardar o rascunho neste aparelho. Termine antes de sair."}
		</p>
	);
}
