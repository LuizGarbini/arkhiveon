import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useActiveCampaignId } from "@/lib/store";
import { getSupabase } from "@/lib/supabase";
import { type StorageContext, storageLimit } from "./storage-context";

const PREVIEW_STORAGE_KEY = "arkhiveon_preview_storage";

function isLocalPreviewHost(): boolean {
	if (typeof window === "undefined") return false;
	const host = window.location.hostname;
	return host === "localhost" || host === "127.0.0.1";
}

function isStorageLabel(value: unknown): value is StorageContext["label"] {
	return value === "free" || value === "pro" || value === "guest_pro";
}

function isStorageStatus(value: unknown): value is StorageContext["status"] {
	return value === "loading" || value === "ready" || value === "error";
}

/**
 * Lê um contexto injetado só no preview local (Supabase falso).
 * Produção nunca entra aqui.
 */
function readPreviewOverride(): StorageContext | null {
	if (!isLocalPreviewHost()) return null;
	const raw = window.localStorage.getItem(PREVIEW_STORAGE_KEY);
	if (!raw) return null;
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object") return null;
		const row = parsed as Record<string, unknown>;
		if (!isStorageStatus(row.status) || !isStorageLabel(row.label)) return null;
		const usedBytes = Number(row.usedBytes);
		const limitBytes = Number(row.limitBytes);
		if (!Number.isFinite(usedBytes) || !Number.isFinite(limitBytes))
			return null;
		return {
			status: row.status,
			label: row.label,
			usedBytes,
			limitBytes,
			usedPdfs: typeof row.usedPdfs === "number" ? row.usedPdfs : null,
			usedImages: typeof row.usedImages === "number" ? row.usedImages : null,
			overLimitSince:
				typeof row.overLimitSince === "string" ? row.overLimitSince : null,
			payerName: typeof row.payerName === "string" ? row.payerName : null,
		};
	} catch {
		return null;
	}
}

const LOADING_CONTEXT: StorageContext = {
	status: "loading",
	label: "free",
	usedBytes: 0,
	limitBytes: storageLimit("free"),
	usedPdfs: null,
	usedImages: null,
	overLimitSince: null,
	payerName: null,
};

function readCampaignStorage(data: unknown): StorageContext {
	if (!data || typeof data !== "object")
		throw new Error("Consumo indisponível");
	const row = data as Record<string, unknown>;
	const readBytes = (key: string) => {
		const value = row[key];
		if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
			throw new Error("Consumo indisponível");
		return value;
	};
	if (
		typeof row.is_owner !== "boolean" ||
		(row.payer_plan !== "pro" && row.payer_plan !== "free")
	)
		throw new Error("Cota indisponível");
	return {
		status: "ready",
		label:
			row.payer_plan === "pro" ? (row.is_owner ? "pro" : "guest_pro") : "free",
		usedBytes: readBytes("payer_used"),
		limitBytes: readBytes("payer_limit"),
		usedPdfs: readBytes("campaign_pdfs"),
		usedImages: readBytes("campaign_images"),
		overLimitSince:
			typeof row.over_limit_since === "string" ? row.over_limit_since : null,
		payerName: null,
		campaignUsage: {
			usedBytes: readBytes("campaign_used"),
			isOwner: row.is_owner,
		},
	};
}

export function useStorageContext(refresh = 0): StorageContext {
	const preview = readPreviewOverride();
	const {
		user,
		plan,
		storageUsedBytes,
		planLoading,
		planStatus,
		overLimitSince,
	} = useAuth();

	const campaignId = useActiveCampaignId();
	const userId = user?.id;
	const key =
		campaignId && userId && !preview
			? JSON.stringify([userId, campaignId, refresh, storageUsedBytes, plan])
			: null;
	const [summary, setSummary] = useState<{
		key: string;
		context: StorageContext;
	}>();

	useEffect(() => {
		if (!campaignId || !key) return;
		let cancelled = false;
		async function load() {
			let context: StorageContext;
			try {
				const client = getSupabase();
				if (!client || !campaignId) throw new Error("Consumo indisponível");
				const { data, error } = await client.rpc("campaign_storage_summary", {
					p_campaign_id: campaignId,
				});
				if (error) throw error;
				context = readCampaignStorage(data);
			} catch {
				context = { ...LOADING_CONTEXT, status: "error" };
			}
			if (!cancelled && key) setSummary({ key, context });
		}
		void load();
		return () => {
			cancelled = true;
		};
	}, [campaignId, key]);

	if (preview) return preview;
	if (campaignId)
		return key && summary?.key === key ? summary.context : LOADING_CONTEXT;

	if (!user || planLoading || planStatus === "loading") {
		return LOADING_CONTEXT;
	}

	if (planStatus === "error") {
		return {
			...LOADING_CONTEXT,
			status: "error",
			limitBytes: storageLimit(plan),
		};
	}

	return {
		status: "ready",
		label: plan === "pro" ? "pro" : "free",
		usedBytes: storageUsedBytes,
		limitBytes: storageLimit(plan),
		usedPdfs: null,
		usedImages: null,
		overLimitSince,
		payerName: null,
	};
}

/** Refaz a leitura do plano/cota no clique (sem useEffect). */
export function useRetryStorage(): () => void {
	const { reloadPlan } = useAuth();
	return reloadPlan;
}
