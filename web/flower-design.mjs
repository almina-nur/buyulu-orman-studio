export const PALETTES = [
  { name: "Ay Lavantası", colors: ["#fbecff", "#d6abe9", "#85559d", "#c7a3ff"] },
  { name: "Şafak Pembesi", colors: ["#fff1ee", "#eba9bc", "#a7577c", "#ffc0ce"] },
  { name: "Orman Nanası", colors: ["#f0ffdc", "#a7dfbc", "#548f78", "#b9ffc6"] },
  { name: "Kehribar Çiyi", colors: ["#fff7d5", "#f0c786", "#a4644c", "#ffdb9d"] },
];

export const FORMS = [
  { id: "moon", name: "Ay Çanağı", rings: [9, 8, 6], width: 1, length: 1, cup: .25,
    path: "M0 5C-27-18-34-58-13-78-1-91 13-80 23-69 44-46 22-11 0 5Z" },
  { id: "star", name: "Orman Yıldızı", rings: [8, 7, 5], width: .69, length: 1.12, cup: .08, profilePower: 1.18,
    path: "M0 5C-12-10-28-42-14-64L0-96C7-70 24-60 22-45 19-23 10-10 0 5Z" },
  { id: "silk", name: "İpek Rozet", rings: [11, 9, 7], width: 1.18, length: .92, cup: .43, scallop: .11,
    path: "M0 5C-30-9-41-42-22-59-20-73-5-77 2-68 14-80 33-63 32-49 39-36 24-6 0 5Z" },
  { id: "lily", name: "Ay Zambağı", rings: [6, 3, 3], width: .91, length: 1.22, cup: .32, profilePower: 1.32,
    path: "M0 7C-8-15-31-28-29-54-27-79-15-83 1-106 3-88 28-82 31-58 35-29 14-10 0 7Z" },
  { id: "daisy", name: "Çiy Papatyası", rings: [15, 12, 8], width: .53, length: 1.04, cup: .11, profilePower: .45,
    path: "M0 4C-13-15-17-52-14-76-12-94 12-98 15-77 18-52 12-17 0 4Z" },
  { id: "clover", name: "Kalp Yoncası", rings: [5, 5, 4], width: 1.52, length: .94, cup: .24, scallop: .20, profilePower: .52,
    path: "M0 6C-12-16-37-34-43-55-49-77-18-94 0-76 17-95 48-79 43-56 39-35 10-15 0 6Z" },
];

export const GROWTH_STAGES = [
  { name: "Kısa sap", scale: .72 },
  { name: "Orta sap", scale: .86 },
  { name: "Uzun sap", scale: 1 },
];

export function growthFor(level = GROWTH_STAGES.length) {
  return GROWTH_STAGES[level - 1];
}

export const AURAS = [
  { name: "Yumuşak aura", scale: 1.04, opacity: .47 },
  { name: "Parlak aura", scale: 1.18, opacity: .72 },
  { name: "Yoğun aura", scale: 1.31, opacity: 1 },
];

export function auraFor(level) {
  return AURAS[level - 1];
}

export function formFor(id) {
  return FORMS.find((form) => form.id === id);
}

export function designDetails(design) {
  return [formFor(design.form).name, growthFor(design.growthLevel).name, auraFor(design.auraLevel).name].join(" · ");
}
