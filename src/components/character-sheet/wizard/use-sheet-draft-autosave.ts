import { useCallback, useEffect, useRef, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import {
	clearSheetDraft,
	type SheetDraftContent,
	type SheetDraftOwner,
	sheetDraftSignature,
	writeSheetDraft,
} from "@/lib/sheet-draft";
import type { CharacterFormValues } from "../types";

const AUTOSAVE_DELAY_MS = 400;

export type SheetDraftStatus = "idle" | "saved" | "failed";

/**
 * Guarda o rascunho enquanto a pessoa preenche. Usa efeito porque assina duas
 * fontes externas: as mudanças do react-hook-form (várias chegam por
 * `setValue`, sem evento do navegador) e a saída da página.
 */
export function useSheetDraftAutosave({
	owner,
	form,
	pristine,
	characterId,
	step,
	modules,
	layoutTemplateId,
}: {
	owner: SheetDraftOwner;
	form: UseFormReturn<CharacterFormValues>;
	/** Assinatura do formulário intocado: igual a ela, não há o que guardar. */
	pristine: string;
} & Omit<SheetDraftContent, "values">) {
	const [status, setStatus] = useState<SheetDraftStatus>("idle");
	const finished = useRef(false);
	const { userId, campaignId } = owner;

	const save = useCallback(() => {
		if (finished.current) return;
		const target = { userId, campaignId };
		const values = form.getValues();
		const content = { characterId, step, modules, layoutTemplateId, values };
		if (sheetDraftSignature(content) === pristine) {
			clearSheetDraft(target, characterId);
			setStatus("idle");
			return;
		}
		setStatus(writeSheetDraft(target, content) ? "saved" : "failed");
	}, [
		userId,
		campaignId,
		form,
		pristine,
		characterId,
		step,
		modules,
		layoutTemplateId,
	]);

	useEffect(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const flush = () => {
			if (timer === undefined) return;
			clearTimeout(timer);
			timer = undefined;
			save();
		};
		const schedule = () => {
			clearTimeout(timer);
			timer = setTimeout(flush, AUTOSAVE_DELAY_MS);
		};
		schedule();
		const subscription = form.watch(schedule);
		window.addEventListener("pagehide", flush);
		return () => {
			subscription.unsubscribe();
			window.removeEventListener("pagehide", flush);
			flush();
		};
	}, [form, save]);

	/** Ficha confirmada: apaga o rascunho e não grava mais. */
	const finish = useCallback(() => {
		finished.current = true;
		clearSheetDraft({ userId, campaignId }, characterId);
	}, [userId, campaignId, characterId]);

	return { status, saveNow: save, finish };
}
