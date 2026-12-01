import { ArrowLeft, ArrowRight, Box, Search } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	ASSET_COLLECTIONS,
	ASSETS,
	type AssetCollection,
	objectArt,
} from "./studio-assets";

type Asset = (typeof ASSETS)[number];
const pageSize = 24;

const packs = ASSET_COLLECTIONS.map((collection) => ({
	collection,
	assets: ASSETS.filter((asset) => asset.collection === collection),
}));

function normalize(text: string) {
	return text
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLocaleLowerCase("pt-BR");
}

const searchIndex = ASSETS.map((asset) => ({
	asset,
	text: normalize(`${asset.name} ${asset.collection}`),
}));

function PackCover({ assets }: { assets: readonly Asset[] }) {
	return (
		<span className="studio-pack-cover" aria-hidden="true">
			{assets.slice(0, 3).map((asset) => (
				<img
					key={asset.id}
					src={objectArt(asset.id)}
					alt=""
					loading="lazy"
					decoding="async"
				/>
			))}
		</span>
	);
}

export function AssetLibrary({
	onPick,
	picked,
	guided,
}: {
	onPick: (asset: Asset) => void;
	picked: string | null;
	guided?: boolean;
}) {
	const [collection, setCollection] = useState<AssetCollection | null>(null);
	const [all, setAll] = useState(false);
	const [query, setQuery] = useState("");
	const [limit, setLimit] = useState(pageSize);
	const search = normalize(useDeferredValue(query).trim());
	const grid = collection !== null || all || Boolean(search);
	const entries = searchIndex
		.filter(
			({ asset, text }) =>
				(!collection || asset.collection === collection) &&
				text.includes(search),
		)
		.map(({ asset }) => asset);

	function browsePacks() {
		setCollection(null);
		setAll(false);
		setQuery("");
		setLimit(pageSize);
	}

	return (
		<section className="studio-shelf" aria-label="Biblioteca de objetos">
			<div className="studio-inspector-title">
				<Box size={18} /> <h3>Biblioteca de objetos</h3>
			</div>
			{(collection || all) && (
				<Button
					type="button"
					size="touch"
					variant="ghost"
					className="studio-pack-back"
					onClick={browsePacks}
				>
					<ArrowLeft /> Coleções
				</Button>
			)}
			<div className="studio-catalog-search studio-library-search">
				<Search size={17} aria-hidden="true" />
				<Input
					className="min-h-11 ps-10"
					type="search"
					aria-label="Buscar objetos"
					data-guide-highlight={
						guided && grid && entries.length === 0 ? "control" : undefined
					}
					placeholder={
						collection
							? `Buscar em ${collection}`
							: "Buscar objetos ou coleções"
					}
					value={query}
					onChange={(event) => {
						setQuery(event.target.value);
						setLimit(pageSize);
					}}
				/>
			</div>
			{grid ? (
				<>
					<div className="studio-library-heading">
						<h4>
							{collection ?? (search ? "Resultados" : "Todos os objetos")}
						</h4>
						<output>
							{entries.length} {entries.length === 1 ? "objeto" : "objetos"}
						</output>
					</div>
					{entries.length ? (
						<div className="studio-asset-grid">
							{entries.slice(0, limit).map((asset, index) => (
								<button
									type="button"
									key={asset.id}
									aria-pressed={picked === asset.id}
									data-guide-highlight={
										guided && index === 0 ? "control" : undefined
									}
									data-guide-cue="Escolha uma peça e clique no mapa para colocá-la."
									onClick={() => onPick(asset)}
									className="studio-asset"
								>
									<img
										className="studio-asset-image"
										src={objectArt(asset.id)}
										alt=""
										loading="lazy"
										decoding="async"
									/>
									<span>{asset.name}</span>
									{!collection && <small>{asset.collection}</small>}
								</button>
							))}
						</div>
					) : (
						<p className="studio-catalog-empty">
							Nenhum objeto encontrado. Tente outro termo.
						</p>
					)}
					{entries.length > limit && (
						<Button
							type="button"
							size="touch"
							variant="outline"
							className="w-full"
							onClick={() => setLimit(limit + pageSize)}
						>
							Mostrar mais objetos
						</Button>
					)}
				</>
			) : (
				<>
					<div className="studio-library-heading">
						<h4>{packs.length} coleções</h4>
						<button
							type="button"
							className="studio-library-all"
							onClick={() => setAll(true)}
						>
							Todos os objetos
						</button>
					</div>
					<div className="studio-asset-grid">
						{packs.map(({ collection: pack, assets }, index) => (
							<button
								type="button"
								key={pack}
								className="studio-pack"
								data-guide-highlight={
									guided && index === 0 ? "control" : undefined
								}
								data-guide-cue="Abra uma coleção para ver as peças do pacote. Você também pode buscar no catálogo inteiro."
								onClick={() => setCollection(pack)}
							>
								<PackCover assets={assets} />
								<span className="studio-pack-label">
									<strong>{pack}</strong>
									<ArrowRight size={13} aria-hidden="true" />
								</span>
								<small>{assets.length} objetos</small>
							</button>
						))}
					</div>
				</>
			)}
		</section>
	);
}
