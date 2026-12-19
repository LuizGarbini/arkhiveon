import { edgeFunctionErrorMessage } from "@/lib/edge-function-error";
import { getSupabase } from "@/lib/supabase";

/** A mesma palavra que o servidor confere (`_shared/delete-account.ts`). */
export const DELETE_ACCOUNT_WORD = "EXCLUIR";

const FALLBACK =
	"Não foi possível confirmar a exclusão. Confira a internet e tente de novo.";

/** Exclui a conta de quem está logado. Lança com texto pronto para a tela. */
export async function requestAccountDeletion(): Promise<void> {
	const supabase = getSupabase();
	if (!supabase) throw new Error("Supabase não está configurado.");
	const { data, error } = await supabase.functions.invoke<{
		deleted?: boolean;
	}>("delete-account", { body: { confirm: DELETE_ACCOUNT_WORD } });
	if (error) throw new Error(await edgeFunctionErrorMessage(error, FALLBACK));
	if (!data?.deleted) throw new Error(FALLBACK);
}
