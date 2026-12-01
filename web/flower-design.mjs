export const PALETTES = [
  { name: "Ay Lavantası", colors: ["#fbecff", "#d6abe9", "#85559d", "#c7a3ff"] },
  { name: "Şafak Pembesi", colors: ["#fff1ee", "#eba9bc", "#a7577c", "#ffc0ce"] },
  { name: "Orman Nanası", colors: ["#f0ffdc", "#a7dfbc", "#548f78", "#b9ffc6"] },
  { name: "Kehribar Çiyi", colors: ["#fff7d5", "#f0c786", "#a4644c", "#ffdb9d"] },
];

export const FORMS = [
  { id: "moon", name: "Ay Çanağı", rings: [9, 8, 6], width: 1, length: 1, cup: .25,
    path: "M0 5C-27-18-34-58-13-78-1-91 13-80 23-69 44-46 22-11 0 5Z" },
  { id: "star", name: "Orman Yıldızı", rings: [8, 7, 5], width: .69, length: 1.12, cup: .08,
    path: "M0 5C-12-10-28-42-14-64L0-96C7-70 24-60 22-45 19-23 10-10 0 5Z" },
  { id: "silk", name: "İpek Rozet", rings: [11, 9, 7], width: 1.18, length: .92, cup: .43,
    path: "M0 5C-30-9-41-42-22-59-20-73-5-77 2-68 14-80 33-63 32-49 39-36 24-6 0 5Z" },
];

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
  return formFor(design.form).name + " · " + auraFor(design.auraLevel).name;
}
