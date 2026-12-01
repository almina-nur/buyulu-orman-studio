import { auraFor, formFor, GROWTH_STAGES, growthFor } from "./flower-design.mjs";

export const STORAGE_PREFIX = "buyulu-orman:flower:v1:";
const HEX = /^#[0-9a-f]{6}$/i;

function valid(entry) {
  return entry && typeof entry.id === "string" && entry.id && formFor(entry.form)
    && typeof entry.palette?.name === "string" && entry.palette.name.length <= 100
    && Array.isArray(entry.palette.colors) && entry.palette.colors.length === 4
    && entry.palette.colors.every((color) => typeof color === "string" && HEX.test(color))
    && Number.isInteger(entry.auraLevel) && auraFor(entry.auraLevel)
    && (entry.growthLevel === undefined
      || (Number.isInteger(entry.growthLevel) && growthFor(entry.growthLevel)))
    && typeof entry.createdAt === "string" && Number.isFinite(Date.parse(entry.createdAt));
}

function newId() {
  if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  return Array.from(globalThis.crypto.getRandomValues(new Uint32Array(4)), (value) => value.toString(16)).join("-");
}

export class CollectionStore {
  constructor(getStorage = () => window.localStorage) {
    this.getStorage = getStorage;
    this.unsaved = new Map();
  }

  list() {
    const entries = new Map(this.unsaved);
    try {
      const storage = this.getStorage();
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (!key?.startsWith(STORAGE_PREFIX)) continue;
        try {
          const entry = JSON.parse(storage.getItem(key));
          if (valid(entry) && key === STORAGE_PREFIX + entry.id) entries.set(entry.id, entry);
        } catch {
          // Bozuk bir kayıt diğer çiçeklerin yüklenmesini kesmez.
        }
      }
    } catch {
      // Depolama kapalıysa bu sekmede tutulan çiçekler kullanılabilir.
    }
    return [...entries.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  save(design) {
    const entry = {
      id: newId(),
      form: design.form,
      palette: { name: design.palette.name, colors: [...design.palette.colors] },
      auraLevel: design.auraLevel,
      growthLevel: design.growthLevel ?? GROWTH_STAGES.length,
      createdAt: new Date().toISOString(),
    };
    try {
      // Her çiçek kendi anahtarına yazılır. Açık iki sekme tek listeyi ezmez.
      this.getStorage().setItem(STORAGE_PREFIX + entry.id, JSON.stringify(entry));
      return { entry, persistent: true };
    } catch {
      this.unsaved.set(entry.id, entry);
      return { entry, persistent: false };
    }
  }
}
