/// <reference types="expo/types" />

// Tipos que os módulos compartilhados da web citam.
interface ImportMeta {
	readonly env: Record<string, string | undefined>;
}
