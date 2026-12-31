import { useNavigate } from "@tanstack/react-router";
import { Info, Pencil, Plus, XIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useToast } from "@/components/ui/toast";
import { emptyAmmoStats } from "@/core/rules/ammo";
import {
	describeItemLine,
	emptyArmorStats,
	emptyWeaponStats,
	type ItemFormTabId,
	itemCategoryKind,
	normalizeItemWeapon,
	sanitizeArmorStats,
	tabStatus,
	validateItemDraft,
} from "@/core/rules/item-mechanics";
import { useAuth } from "@/lib/auth";
import { resolveItemImageUrl } from "@/lib/character-images";
import type { Item } from "@/lib/store";
import {
	itemDefaults,
	useActiveCampaignRole,
	useImageAssetLookup,
	useIsWorldStaff,
	useRPGStore,
} from "@/lib/store";
import {
	canCreateCampaignItem,
	canManageOwnItem,
} from "@/lib/worldbuilding/item-ownership";
import { ItemAmmoTab } from "./item-form/item-ammo-tab";
import { ItemAttackTab, ItemDefenseTab } from "./item-form/item-attack-tab";
import { ItemBonusTab } from "./item-form/item-bonus-tab";
import { ItemDescriptionTab } from "./item-form/item-description-tab";
import type { ItemFormValues } from "./item-form/item-form-controls";
import {
	buildItemTabs,
	ItemFormMobileHeader,
	ItemFormSidebar,
} from "./item-form/item-form-sidebar";
import { ItemIdentityTab } from "./item-form/item-identity-tab";
import { Button } from "./ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "./ui/dialog";

export function ItemForm() {
	const role = useActiveCampaignRole();
	if (!canCreateCampaignItem(role)) return null;
	return (
		<ItemFormDialog
			trigger={
				<Button
					variant="default"
					size="sm"
					aria-keyshortcuts="Alt+N"
					data-shortcut-action="new"
				>
					<Plus className="h-3.5 w-3.5" />
					Novo Item
				</Button>
			}
		/>
	);
}

interface ItemEditButtonProps {
	item: Item;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
	trigger?: ReactNode;
	/** Aba aberta ao entrar no cadastro. A ficha manda "bonus" quando falta número. */
	initialTab?: ItemFormTabId;
}

export function ItemEditButton({
	item,
	open,
	onOpenChange,
	trigger,
	initialTab,
}: ItemEditButtonProps) {
	const { user } = useAuth();
	const isStaff = useIsWorldStaff();
	if (!canManageOwnItem(item, user?.id, isStaff)) return null;
	return (
		<ItemFormDialog
			item={item}
			open={open}
			onOpenChange={onOpenChange}
			initialTab={initialTab}
			trigger={
				trigger === undefined ? (
					<Button variant="ghost" size="sm">
						<Pencil className="h-3.5 w-3.5" />
						Editar
					</Button>
				) : (
					trigger
				)
			}
		/>
	);
}

interface ItemFormDialogProps {
	item?: Item;
	trigger?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
	initialTab?: ItemFormTabId;
}

/**
 * Desktop: Dialog ~920 px com coluna lateral e uma aba por vez.
 * Mobile (< sm): sheet de altura cheia ancorado embaixo, sem X, footer fixo.
 */
const DIALOG_LAYOUT =
	"flex flex-col gap-0 overflow-hidden p-0 " +
	// mobile: sheet
	"top-auto bottom-0 left-0 h-[calc(100dvh-2.5rem)] w-full max-w-none translate-x-0 translate-y-0 rounded-t-3xl rounded-b-none border-x-0 border-b-0 " +
	// desktop: dialog centralizado
	"sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:h-[min(85vh,720px)] sm:w-[calc(100%-2rem)] sm:max-w-[920px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border";

function ItemFormDialog({
	item,
	trigger,
	open: openProp,
	onOpenChange,
	initialTab = "identity",
}: ItemFormDialogProps) {
	const [internalOpen, setInternalOpen] = useState(false);
	const open = openProp ?? internalOpen;
	const setOpen = onOpenChange ?? setInternalOpen;

	return (
		<Dialog open={open} onOpenChange={setOpen} keepTypedOnOutsidePress>
			{trigger && <DialogTrigger render={trigger as React.ReactElement} />}
			<DialogContent className={DIALOG_LAYOUT} showCloseButton={false}>
				{open && (
					<ItemFormContent
						key={`${item?.id ?? "new"}:${initialTab}`}
						item={item}
						setOpen={setOpen}
						initialTab={initialTab}
					/>
				)}
			</DialogContent>
		</Dialog>
	);
}

interface ItemFormContentProps {
	item?: Item;
	setOpen: (open: boolean) => void;
	initialTab?: ItemFormTabId;
}

const TAB_SUBTITLES: Record<ItemFormTabId, string> = {
	identity: "Nome, imagem e classificação.",
	mechanics: "Como a arma ataca e quanto dano causa.",
	bonus: "O que o item soma em quem o usa.",
	description: "História, sintonização, publicação e conexões.",
};

function ItemFormContent({
	item,
	setOpen,
	initialTab = "identity",
}: ItemFormContentProps) {
	const isEdit = Boolean(item);
	const mode = isEdit ? "edit" : "create";
	const toast = useToast();

	const addItem = useRPGStore((state) => state.addItem);
	const updateItem = useRPGStore((state) => state.updateItem);
	const activeCampaignId = useRPGStore((state) => state.activeCampaignId);
	const navigate = useNavigate();
	const { user } = useAuth();
	const imageAssets = useImageAssetLookup();

	const initialCampaignIds = activeCampaignId ? [activeCampaignId] : [];
	const [activeTab, setActiveTab] = useState<ItemFormTabId>(initialTab);
	const [showLegacyNotes] = useState(() =>
		Boolean(item?.stats?.trim() || item?.properties?.trim()),
	);

	const form = useForm<ItemFormValues>({
		defaultValues: item
			? {
					...itemDefaults,
					...item,
					weapon: normalizeItemWeapon(item.weapon),
					campaignIds: item.campaignIds?.length
						? item.campaignIds
						: initialCampaignIds,
				}
			: {
					...itemDefaults,
					campaignIds: initialCampaignIds,
					type: "Arma",
					weapon: emptyWeaponStats(),
					bonuses: [],
					abilityBonuses: [],
					origin: { kind: "blank" },
				},
	});
	const {
		handleSubmit,
		control,
		setValue,
		getValues,
		formState: { isSubmitting },
	} = form;

	const watched = useWatch({ control }) as ItemFormValues;
	const name = watched.name ?? "";
	const kind = itemCategoryKind(watched.type);
	const tabs = buildItemTabs(kind);
	const currentTab: ItemFormTabId =
		activeTab === "mechanics" &&
		kind !== "weapon" &&
		kind !== "armor" &&
		kind !== "ammo"
			? "identity"
			: activeTab;
	const statuses = tabStatus(watched, mode);
	const { errors } = validateItemDraft(watched);
	const canSubmit = Boolean(name.trim());
	const imageSrc =
		resolveItemImageUrl(
			{
				imageUrl: watched.imageUrl ?? "",
				imageAssetId: watched.imageAssetId,
			} as Item,
			imageAssets,
		) || undefined;

	const placeholderName = kind === "weapon" ? "Arma sem nome" : "Item sem nome";
	const title = isEdit
		? kind === "weapon"
			? "Editar arma"
			: "Editar item"
		: kind === "weapon"
			? "Criar arma personalizada"
			: "Novo item";
	const subtitle =
		currentTab === "identity" && !isEdit && kind === "weapon"
			? "Comece pelo nome e pela imagem. Dano e propriedades ficam na aba Ataque."
			: currentTab === "mechanics" && kind === "armor"
				? "Quanto a armadura protege."
				: currentTab === "mechanics" && kind === "ammo"
					? "Dano, adicionais e condições que esta munição aplica no disparo."
					: TAB_SUBTITLES[currentTab];

	function handleCategoryChange(type: string) {
		setValue("type", type, { shouldDirty: true });
		const nextKind = itemCategoryKind(type);
		const values = getValues();
		if (nextKind === "weapon" && !values.weapon)
			setValue("weapon", emptyWeaponStats(), { shouldDirty: true });
		if (nextKind === "armor" && !values.armor)
			setValue("armor", emptyArmorStats(type === "Escudo"), {
				shouldDirty: true,
			});
		if (nextKind === "ammo" && !values.ammo)
			setValue("ammo", emptyAmmoStats(), { shouldDirty: true });
	}

	function onSubmit(data: ItemFormValues) {
		const check = validateItemDraft(data);
		if (!check.ok) {
			setActiveTab(check.errors.name ? "identity" : "mechanics");
			return;
		}
		const dataKind = itemCategoryKind(data.type);
		const payload: ItemFormValues = {
			...data,
			weapon:
				dataKind === "weapon" && data.weapon
					? {
							...data.weapon,
							customProperties: data.weapon.customProperties.filter(Boolean),
						}
					: undefined,
			armor: dataKind === "armor" ? sanitizeArmorStats(data.armor) : undefined,
			ammo: dataKind === "ammo" ? data.ammo : undefined,
			bonuses: data.bonuses?.length ? data.bonuses : undefined,
			abilityBonuses: data.abilityBonuses?.length
				? data.abilityBonuses
				: undefined,
			slot: data.slot || undefined,
		};
		let createdId: string | null = null;
		if (isEdit && item) {
			updateItem(item.id, payload, user?.id);
			const syncError = useRPGStore.getState().syncError;
			if (syncError) {
				toast.error({
					title: "Erro ao atualizar item",
					description: syncError,
				});
				return;
			}
		} else {
			const created = addItem(payload, user?.id);
			if (created?.id) {
				createdId = created.id;
			} else {
				const syncError = useRPGStore.getState().syncError;
				toast.error({
					title: "Erro ao criar item",
					description:
						syncError ||
						"Não foi possível salvar o item. Verifique se você possui uma campanha ativa vinculada a um Mundo.",
				});
				return;
			}
		}
		setOpen(false);
		if (createdId) {
			void navigate({
				to: "/items/$itemId",
				params: { itemId: createdId },
				search: { edit: true },
			});
		}
	}

	const footerMessage = !canSubmit
		? `Dê um nome para criar ${kind === "weapon" ? "a arma" : "o item"}.`
		: null;

	return (
		<form
			onSubmit={handleSubmit(onSubmit)}
			className="flex h-full min-h-0 flex-col"
		>
			<ItemFormMobileHeader
				name={name}
				placeholderName={placeholderName}
				category={watched.type ?? ""}
				rarity={watched.rarity ?? "comum"}
				imageSrc={imageSrc}
				tabs={tabs}
				activeTab={currentTab}
				onTabChange={setActiveTab}
			/>
			<div className="flex min-h-0 flex-1 border-t border-border/60 sm:border-t-0">
				<ItemFormSidebar
					name={name}
					placeholderName={placeholderName}
					line={describeItemLine(watched)}
					category={watched.type ?? ""}
					rarity={watched.rarity ?? "comum"}
					imageSrc={imageSrc}
					tabs={tabs}
					activeTab={currentTab}
					onTabChange={setActiveTab}
					statuses={statuses}
					kind={kind}
					weapon={watched.weapon}
					armor={watched.armor}
					ammo={watched.ammo}
				/>
				<div className="flex min-w-0 flex-1 flex-col">
					<DialogHeader className="relative shrink-0 gap-1 border-b border-border/60 max-sm:sr-only sm:ps-6 sm:pe-16 sm:pt-5 sm:pb-4">
						<DialogTitle className="font-display text-lg [overflow-wrap:anywhere] suave:font-sans suave:font-semibold">
							{title}
						</DialogTitle>
						<DialogDescription className="text-[13px]">
							{subtitle}
						</DialogDescription>
						<DialogClose
							render={
								<Button
									type="button"
									variant="ghost"
									size="icon-sm"
									className="absolute top-4 end-4 hidden text-muted-foreground hover:bg-muted/50 hover:text-foreground sm:inline-flex"
								/>
							}
						>
							<XIcon />
							<span className="sr-only">Fechar</span>
						</DialogClose>
					</DialogHeader>

					<div
						className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6"
						data-testid={`item-tab-${currentTab}`}
					>
						{currentTab === "identity" ? (
							<ItemIdentityTab
								form={form}
								mode={mode}
								onCategoryChange={handleCategoryChange}
							/>
						) : null}
						{currentTab === "mechanics" && kind === "weapon" ? (
							<ItemAttackTab form={form} errors={errors} />
						) : null}
						{currentTab === "mechanics" && kind === "armor" ? (
							<ItemDefenseTab form={form} />
						) : null}
						{currentTab === "mechanics" && kind === "ammo" ? (
							<ItemAmmoTab form={form} errors={errors} />
						) : null}
						{currentTab === "bonus" ? <ItemBonusTab form={form} /> : null}
						{currentTab === "description" ? (
							<ItemDescriptionTab
								form={form}
								itemId={item?.id}
								showLegacyNotes={showLegacyNotes}
							/>
						) : null}
					</div>

					<div className="flex shrink-0 items-center gap-3 border-t border-border/60 bg-card-elevated/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
						{footerMessage ? (
							<p
								className="hidden items-center gap-1.5 text-[12px] text-muted-foreground sm:flex"
								aria-live="polite"
							>
								<Info className="h-3.5 w-3.5 text-primary" />
								{footerMessage}
							</p>
						) : null}
						<div className="flex flex-1 items-center gap-2 sm:flex-none sm:ml-auto">
							<Button
								type="button"
								variant="outline"
								className="h-12 flex-1 sm:h-9 sm:flex-none"
								onClick={() => setOpen(false)}
							>
								Cancelar
							</Button>
							<Button
								type="submit"
								className="h-12 flex-1 sm:h-9 sm:flex-none"
								disabled={!canSubmit}
								title={footerMessage ?? undefined}
								loading={isSubmitting}
								loadingText="Salvando..."
							>
								<span className="sm:hidden">{isEdit ? "Salvar" : "Criar"}</span>
								<span className="hidden sm:inline">
									{isEdit
										? "Salvar alterações"
										: kind === "weapon"
											? "Criar arma"
											: "Criar item"}
								</span>
							</Button>
						</div>
					</div>
				</div>
			</div>
		</form>
	);
}
