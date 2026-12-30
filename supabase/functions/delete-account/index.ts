/**
 * delete-account — o usuário logado exclui a própria conta, para sempre.
 *
 * POST { confirm: "EXCLUIR" }. O usuário vem do token; nenhum id do corpo é
 * lido. A regra do que sai e do que fica está na migration
 * 20261219200000_delete_user_account.
 *
 * Segredos reusados: R2_*, IMAGES_PRIVATE_R2_*, LIBRARY_R2_* e
 * STRIPE_SECRET_KEY. Bucket sem configuração é pulado.
 */
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import {
	DeleteObjectsCommand,
	ListObjectsV2Command,
	type ListObjectsV2CommandOutput,
	S3Client,
} from "https://esm.sh/@aws-sdk/client-s3@3.540.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.8";
import {
	cancelAllSubscriptions,
	deleteAccount,
	type DeletedData,
	type FileStore,
} from "../_shared/delete-account.ts";

const corsHeaders = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Headers":
		"authorization, x-client-info, apikey, content-type",
	"Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { ...corsHeaders, "Content-Type": "application/json" },
	});
}

function fileStore(
	bucketVar: string,
	keyVar: string,
	secretVar: string,
): FileStore | null {
	const Bucket = Deno.env.get(bucketVar) ?? "";
	const endpoint = Deno.env.get("R2_ENDPOINT") ?? "";
	const accessKeyId = Deno.env.get(keyVar) ?? "";
	const secretAccessKey = Deno.env.get(secretVar) ?? "";
	if (!Bucket || !endpoint || !accessKeyId || !secretAccessKey) {
		console.error(`delete-account: ${bucketVar} sem configuração, pulado.`);
		return null;
	}
	const s3 = new S3Client({
		region: "auto",
		endpoint,
		credentials: { accessKeyId, secretAccessKey },
	});
	return {
		name: bucketVar,
		listKeys: async (Prefix) => {
			const keys: string[] = [];
			let ContinuationToken: string | undefined;
			do {
				const page: ListObjectsV2CommandOutput = await s3.send(
					new ListObjectsV2Command({ Bucket, Prefix, ContinuationToken }),
				);
				for (const item of page.Contents ?? [])
					if (item.Key) keys.push(item.Key);
				ContinuationToken = page.NextContinuationToken;
			} while (ContinuationToken);
			return keys;
		},
		deleteKeys: async (keys) => {
			const result = await s3.send(
				new DeleteObjectsCommand({
					Bucket,
					Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true },
				}),
			);
			if (result.Errors?.length)
				throw new Error(`${result.Errors.length} arquivos não apagados`);
		},
	};
}

serve(async (req) => {
	if (req.method === "OPTIONS")
		return new Response("ok", { headers: corsHeaders });
	if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

	try {
		const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
		const userClient = createClient(
			supabaseUrl,
			Deno.env.get("SUPABASE_ANON_KEY") ?? "",
			{
				global: {
					headers: { Authorization: req.headers.get("Authorization") ?? "" },
				},
				auth: { persistSession: false },
			},
		);
		const {
			data: { user },
			error: authError,
		} = await userClient.auth.getUser();
		if (authError || !user) return json({ error: "Unauthorized" }, 401);

		const admin = createClient(
			supabaseUrl,
			Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
			{ auth: { persistSession: false } },
		);
		const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");

		const result = await deleteAccount(
			user.id,
			await req.json().catch(() => null),
			{
				cancelSubscriptions: stripeKey
					? async () => {
							const Stripe = (await import("https://esm.sh/stripe@14.14.0"))
								.default;
							const stripe = new Stripe(stripeKey, {
								apiVersion: "2024-04-10",
								httpClient: Stripe.createFetchHttpClient(),
							});
							return cancelAllSubscriptions(stripe, user);
						}
					: null,
				deleteData: async () => {
					const { data, error } = await admin.rpc("delete_user_account", {
						p_user_id: user.id,
					});
					if (error) throw new Error(error.message);
					return data as DeletedData;
				},
				imageStores: [
					fileStore("R2_BUCKET_NAME", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"),
					fileStore(
						"IMAGES_PRIVATE_R2_BUCKET",
						"IMAGES_PRIVATE_R2_ACCESS_KEY_ID",
						"IMAGES_PRIVATE_R2_SECRET_ACCESS_KEY",
					),
				].filter((store): store is FileStore => store !== null),
				libraryStore: fileStore(
					"LIBRARY_R2_BUCKET",
					"LIBRARY_R2_ACCESS_KEY_ID",
					"LIBRARY_R2_SECRET_ACCESS_KEY",
				),
			},
		);
		return json(result.body, result.status);
	} catch (error) {
		console.error(
			"delete-account",
			error instanceof Error ? error.message : "erro",
		);
		return json({ error: "Não foi possível excluir a conta agora." }, 500);
	}
});
