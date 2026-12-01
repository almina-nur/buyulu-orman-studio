import { designDetails, formFor } from "./flower-design.mjs";
import { CollectionStore, STORAGE_PREFIX } from "./collection-store.mjs";
import { BouquetView } from "./bouquet-view.mjs";

const $ = (selector) => document.querySelector(selector);
const DATE = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short" });
const SVG_NS = "http://www.w3.org/2000/svg";

function element(name, className, text) {
  const node = document.createElement(name);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function thumbnail(entry) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "-110 -110 220 220");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("specimen-flower");
  svg.style.background = "radial-gradient(circle, " + entry.palette.colors[3] + "52, transparent 72%)";
  const form = formFor(entry.form);
  form.rings.forEach((count, ring) => {
    for (let index = 0; index < count; index += 1) {
      const petal = document.createElementNS(SVG_NS, "path");
      petal.setAttribute("d", form.path);
      petal.setAttribute("fill", entry.palette.colors[2 - ring]);
      petal.setAttribute("stroke", entry.palette.colors[1]);
      petal.setAttribute("stroke-width", "1.2");
      petal.setAttribute("transform", "rotate(" + (360 * index / count + ring * 19) + ") scale(" + [1, .73, .48][ring] + ")");
      svg.append(petal);
    }
  });
  const center = document.createElementNS(SVG_NS, "circle");
  center.setAttribute("r", "13");
  center.setAttribute("fill", "#f4ce83");
  svg.append(center);
  return svg;
}

export class FlowerCollection {
  constructor(onOpen) {
    this.store = new CollectionStore();
    this.list = $("#collection-list");
    this.empty = $("#collection-empty");
    this.status = $("#collection-status");
    this.selectionText = $("#selection-count");
    this.selected = new Set();
    this.openButton = $("#open-bouquet");
    this.dialog = $("#bouquet-dialog");
    this.view = new BouquetView($("#bouquet-canvas"));
    this.onOpen = onOpen;

    this.list.addEventListener("change", (event) => {
      const input = event.target;
      if (!input.matches("input[data-flower]")) return;
      if (input.checked) this.selected.add(input.dataset.flower);
      else this.selected.delete(input.dataset.flower);
      this.updateSelection();
    });
    this.openButton.addEventListener("click", () => {
      this.open(this.entries.filter((entry) => this.selected.has(entry.id)));
    });
    $("#bouquet-close").addEventListener("click", () => this.dialog.close());
    $("#bouquet-left").addEventListener("click", () => this.view.rotate(-.35));
    $("#bouquet-right").addEventListener("click", () => this.view.rotate(.35));
    $("#bouquet-reset").addEventListener("click", () => this.view.reset());
    this.dialog.addEventListener("close", () => this.view.hide());
    window.addEventListener("storage", (event) => {
      if (event.key === null || event.key.startsWith(STORAGE_PREFIX)) this.render();
    });
    this.render();
  }

  add(design) {
    const { entry, persistent } = this.store.save(design);
    this.selected.add(entry.id);
    this.render();
    this.status.textContent = persistent ? "Çiçek koleksiyona kaydedildi."
      : "Tarayıcı depolamaya izin vermedi. Çiçek bu sayfa açıkken kullanılabilir.";
    return entry;
  }

  updateSelection() {
    const length = this.selected.size;
    this.selectionText.textContent = length + " çiçek seçili";
    this.openButton.disabled = length === 0;
  }

  render() {
    this.entries = this.store.list();
    const available = new Set(this.entries.map((entry) => entry.id));
    for (const id of this.selected) if (!available.has(id)) this.selected.delete(id);
    this.empty.hidden = this.entries.length > 0;
    const focused = document.activeElement?.dataset.flower;
    this.list.replaceChildren(...this.entries.map((entry) => this.row(entry)));
    if (focused) [...this.list.querySelectorAll("input")].find((node) => node.dataset.flower === focused)?.focus();
    this.updateSelection();
  }

  row(entry) {
    const item = element("li", "specimen");
    const label = element("label", "specimen-label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.dataset.flower = entry.id;
    input.checked = this.selected.has(entry.id);
    const copy = element("span", "specimen-copy");
    const title = element("strong", "", entry.palette.name);
    const description = element("span", "", designDetails(entry));
    const date = element("time", "", DATE.format(new Date(entry.createdAt)));
    date.dateTime = entry.createdAt;
    copy.append(title, description, date);
    label.append(thumbnail(entry), copy, input);
    item.append(label);
    return item;
  }

  open(flowers) {
    if (!flowers.length || this.dialog.open) return;
    this.onOpen();
    const summary = $("#bouquet-summary");
    summary.textContent = flowers.length === 1 ? flowers[0].palette.name + " · " + designDetails(flowers[0])
      : flowers.length + " çiçek · " + [...new Set(flowers.map((entry) => entry.palette.name))].join(", ");
    const hasCanvas = this.view.show(flowers);
    $("#bouquet-canvas").hidden = !hasCanvas;
    $("#bouquet-controls").hidden = !hasCanvas;
    $("#bouquet-hint").hidden = !hasCanvas;
    $("#bouquet-error").hidden = hasCanvas;
    this.dialog.showModal();
  }
}
