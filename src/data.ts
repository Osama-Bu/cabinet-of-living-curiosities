import raw from "./plates.json";
import spritesRaw from "./sprites.json";

export type Category = "birds" | "botanicals" | "insects" | "fish" | "marine" | "celestial" | "maps" | "anatomy";
export type Plate = {
  id: string; category: Category; title: string; source: string; bhl: string | null; flickr: string;
  w: number; h: number; files: { full: string; m: string; s: string }; latin: string;
};

// Best-effort binomials / Latin labels for each plate, in plates.json order per category.
const LATIN: Record<Category, string[]> = {
  birds: ["Trochilidae", "Colibri thalassinus", "Trochilus polytmus", "Nidus trochili", "Trochilidae", "Alisterus scapularis",
    "Polytelis swainsonii", "Strigops habroptilus", "Calyptorhynchus banksii", "Paradisaea apoda", "Paradisaea rubra", "Paradisaea minor", "Florisuga fusca"],
  botanicals: ["Papaver rhoeas", "Alocasia lowii", "Dracaena terminalis", "Chrysanthemum indicum", "Euphorbia pulcherrima",
    "Odontoglossum crispum", "Paphiopedilum insigne", "Laeliocattleya", "Nymphaea odorata", "Nymphaea rubra", "Strelitzia reginae", "Strelitzia reginae", "Amanita muscaria"],
  insects: ["Coleoptera varia", "Dynastes hercules", "Papilio paris", "Chalcosoma atlas", "Aeshna cyanea", "Chrysiridia rhipheus",
    "Attacus atlas", "Morpho menelaus", "Argema mittrei", "Acherontia atropos", "Actias luna"],
  fish: ["Pisces amboinenses", "Pterois volitans", "Pisces indici", "Scorpaenidae", "Dactylopterus volitans", "Holacanthus ciliaris",
    "Rhinecanthus aculeatus", "Exocoetus volitans", "Lampris guttatus", "Regalecus glesne"],
  marine: ["Discomedusae", "Medusa aurita", "Pelagia noctiluca", "Discomedusae", "Chrysaora cyclonota", "Aurelia aurita",
    "Physalia physalis", "Asteroidea", "Radiolaria", "Octopus vulgaris", "Brachyura abyssalis", "Loligo vulgaris", "Physeter macrocephalus"],
  celestial: ["Eclipsis solis", "Corona solaris", "Radiolaria", "Phaeodaria", "Acantharia"],
  maps: ["Mundus subterraneus", "Carolina et Florida", "Tabula geologica", "Mare atlanticum", "Charta glacialis",
    "Lutetia Parisiorum", "Scania", "Insula Dioscoridis"],
  anatomy: ["Homo sapiens", "Cranium humanum", "Elephas maximus", "Chiroptera", "Chamaeleo vulgaris", "Panthera tigris",
    "Rhinoceros unicornis", "Cranium", "Triceratops prorsus"],
};

export const CATEGORIES: { key: Category; latin: string; english: string }[] = [
  { key: "birds", latin: "Aves", english: "Birds" },
  { key: "botanicals", latin: "Flora", english: "Botanicals" },
  { key: "insects", latin: "Insecta", english: "Insects" },
  { key: "fish", latin: "Pisces", english: "Fishes" },
  { key: "marine", latin: "Marina", english: "Marine" },
  { key: "celestial", latin: "Caelestia", english: "Celestial" },
  { key: "maps", latin: "Tabulae", english: "Maps" },
  { key: "anatomy", latin: "Anatomia", english: "Anatomy" },
];

const base = import.meta.env.BASE_URL;
export const asset = (p: string) => base + p.replace(/^\//, "");

const counters: Partial<Record<Category, number>> = {};
export const PLATES: Plate[] = (raw as Omit<Plate, "latin">[]).map(p => {
  const i = counters[p.category] ?? 0; counters[p.category] = i + 1;
  return { ...p, latin: LATIN[p.category][i] ?? p.category };
});
export const byId = (id: string) => PLATES.find(p => p.id === id)!;
export const byCat = (c: Category) => PLATES.filter(p => p.category === c);

export type SpriteMeta = { plate: string; paper: [number, number, number]; w: number; h: number; src_box: [number, number, number, number] };
export const SPRITES = spritesRaw as Record<"hummingbird" | "morpho" | "fish" | "jelly" | "beetle", SpriteMeta>;
