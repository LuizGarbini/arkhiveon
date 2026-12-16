const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const root = path.resolve(__dirname, "../..");
const config = getDefaultConfig(__dirname);

// Regras e tipos puros compartilhados com a versão web (alias "@/" no tsconfig).
config.watchFolders.push(
	path.join(root, "src/core"),
	path.join(root, "src/lib"),
	path.join(root, "supabase/functions/_shared"),
);
// As dependências vêm sempre do app: nunca da versão web, na raiz.
config.resolver.nodeModulesPaths = [path.join(__dirname, "node_modules")];

module.exports = config;
