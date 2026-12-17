/**
 * Nome que a pessoa escolheu no cadastro. Contas por e-mail gravavam só `name`;
 * Google e Discord gravam `full_name`. O e-mail nunca entra no lugar do nome,
 * porque este texto aparece para a mesa inteira.
 */
export function personName(
	user: { user_metadata?: unknown } | null | undefined,
): string | null {
	const metadata = user?.user_metadata;
	if (!metadata || typeof metadata !== "object") return null;
	const { full_name, name } = metadata as Record<string, unknown>;
	for (const value of [full_name, name]) {
		if (typeof value !== "string") continue;
		const text = value.trim();
		if (text && !text.includes("@")) return text.slice(0, 80);
	}
	return null;
}

/** Rótulo de quem está na equipe. O e-mail só chega ao titular da campanha. */
export function memberLabel(member: {
	name?: string | null;
	email?: string | null;
}): string {
	return member.name || member.email || "Participante";
}
