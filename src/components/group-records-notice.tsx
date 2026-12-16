import { HardDrive } from "lucide-react";
import { useRPGStore } from "@/lib/store";

/** Servidor sem a atualização: missões e saques ainda não chegam ao grupo. */
export function GroupRecordsNotice() {
	const onlyHere = useRPGStore((state) => state.groupRecordsStatus === "local");
	if (!onlyHere) return null;
	return (
		<output className="flex items-start gap-2.5 rounded-xl border border-border/70 bg-card-elevated p-3 text-sm text-muted-foreground">
			<HardDrive className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
			Missões e tesouros estão guardados só neste aparelho. Eles chegam ao grupo
			sozinhos quando o servidor for atualizado.
		</output>
	);
}
