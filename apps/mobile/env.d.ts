/// <reference types="expo/types" />

// Tipos que os módulos compartilhados da web citam. No Vite, DEV é booleano;
// as variáveis VITE_* chegam como texto.
interface ImportMetaEnv {
	readonly DEV: boolean;
	readonly VITE_ENABLE_DESIGN_SYSTEM?: string;
	readonly VITE_ENABLE_TRANSFER_CAMPAIGN_OWNERSHIP?: string;
	readonly VITE_R2_PUBLIC_URL?: string;
	readonly VITE_SUPABASE_ANON_KEY?: string;
	readonly VITE_SUPABASE_KEY?: string;
	readonly VITE_SUPABASE_URL?: string;
}

interface ImportMeta {
	readonly env: ImportMetaEnv;
}
