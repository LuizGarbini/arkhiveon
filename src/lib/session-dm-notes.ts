import { getSupabase } from "./supabase";

/**
 * Notas do mestre de cada sessão. Elas ficam em `session_dm_notes`, que só
 * mestre e co-mestre leem, e não em `sessions.data`, que a mesa inteira recebe.
 * A gravação segue junto com a sessão: o banco separa o texto (ver a migração
 * 20261217020000). Sem a migração, o texto continua em `data` e nada se perde.
 */

/** A tabela ainda não existe neste servidor. */
function isMissingTable(error: { code?: string }): boolean {
	return error.code === "42P01" || error.code === "PGRST205";
}

/** `null`: o servidor ainda guarda as notas dentro da sessão. */
export async function loadSessionDmNotes(
	sessionIds: readonly string[],
): Promise<Map<string, string> | null> {
	const supabase = getSupabase();
	const notes = new Map<string, string>();
	if (!supabase) return null;
	// O endereço da consulta tem limite de tamanho: poucas dezenas por vez.
	for (let from = 0; from < sessionIds.length; from += 80) {
		const { data, error } = await supabase
			.from("session_dm_notes")
			.select("session_id,notes")
			.in("session_id", sessionIds.slice(from, from + 80));
		if (error) {
			if (isMissingTable(error)) return null;
			throw error;
		}
		for (const row of data) notes.set(row.session_id, row.notes);
	}
	return notes;
}

/** Junta as notas às sessões. A nota já separada vale mais que a antiga. */
export async function attachSessionDmNotes(
	sessions: readonly unknown[],
): Promise<unknown[]> {
	const list = sessions as readonly { id: string; dmNotes?: string }[];
	if (list.length === 0) return [];
	const notes = await loadSessionDmNotes(list.map(({ id }) => id));
	if (!notes) return [...list];
	return list.map((session) => {
		const dmNotes = notes.get(session.id) ?? session.dmNotes;
		return dmNotes === undefined ? session : { ...session, dmNotes };
	});
}
