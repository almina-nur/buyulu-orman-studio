import { auraFor, designDetails, FORMS, GROWTH_STAGES, growthFor, PALETTES } from "./flower-design.mjs";

const SVG_NS = "http://www.w3.org/2000/svg";
const PALETTE_VARS = ["--petal-light", "--petal-mid", "--petal-dark", "--aura"];
const STEM_BASE_Y = 435;
const BLOOM_Y = 253;
const INSTRUCTIONS = [
  "Tek parmakla tohumu filizlendir.",
  "Tek parmağı yeniden göstererek sapı uzat veya V işaretiyle çiçeği aç.",
  "V işaretini tekrarlayarak formu değiştir veya başparmakla renk ve ışıltı ekle.",
  "Açık avucunu göstererek kartı oluştur.",
];

function stemGeometry(scale) {
  const shift = STEM_BASE_Y * (1 - scale);
  return { shift, bloomY: BLOOM_Y * scale + shift };
}

function svgElement(name, attributes) {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
}

export class FlowerScene {
  constructor() {
    this.stage = document.querySelector("#stage");
    this.svg = document.querySelector("#flower");
    this.card = document.querySelector("#flower-card");
    this.note = document.querySelector("#scene-note");
    this.steps = [...document.querySelectorAll("[data-step]")];
    this.stateText = document.querySelector("#stage-state");
    this.title = document.querySelector("#card-title");
    this.details = document.querySelector("#card-details");
    this.reset();
  }

  drawRing(id, count, scale, offset, form) {
    const group = this.svg.querySelector("#petals-" + id);
    group.replaceChildren();
    for (let index = 0; index < count; index += 1) {
      const petal = svgElement("path", {
        d: form.path,
        transform: "rotate(" + (offset + index * 360 / count) + ") scale(" + scale + ")",
        fill: "url(#petal)", stroke: "#fff0fc", "stroke-opacity": ".37", "stroke-width": "1.2",
      });
      group.append(petal);
    }
  }

  reset() {
    this.state = { growthLevel: 0, petals: 0, palette: 0, form: 0, auraLevel: 1, colored: false, complete: false };
    this.render();
    this.note.textContent = INSTRUCTIONS[0];
  }

  next() {
    const { growthLevel, petals, colored } = this.state;
    return !growthLevel ? 0 : !petals ? 1 : !colored ? 2 : 3;
  }

  instruction() {
    const next = this.next();
    if (next === 1 && this.state.growthLevel === GROWTH_STAGES.length) return "V işaretiyle çiçeği aç.";
    return INSTRUCTIONS[next];
  }

  apply(label) {
    const state = this.state;
    if (state.complete) return null;
    const expected = this.steps[this.next()].dataset.step;
    const canRepeat = (label === "FILIZLEN" && state.growthLevel > 0 && state.growthLevel < GROWTH_STAGES.length)
      || (label === "TAC_YAPRAK" && state.petals > 0)
      || (label === "RENK_ISILTI" && state.colored);
    if (label !== expected && !canRepeat) {
      this.note.textContent = this.instruction();
      return null;
    }

    let message;
    switch (label) {
      case "FILIZLEN":
        state.growthLevel += 1;
        message = state.growthLevel === 1 ? "Tohum filizlendi."
          : "Sap uzadı · " + growthFor(state.growthLevel).name;
        break;
      case "TAC_YAPRAK":
        state.form = state.petals === 0 ? 0 : (state.form + 1) % FORMS.length;
        state.petals = Math.min(3, state.petals + 1);
        message = FORMS[state.form].name + " · " + state.petals + " taç yaprak katmanı";
        break;
      case "RENK_ISILTI":
        state.palette = (state.palette + 1) % PALETTES.length;
        if (state.colored) state.auraLevel = state.auraLevel % 3 + 1;
        state.colored = true;
        message = PALETTES[state.palette].name + " · " + auraFor(state.auraLevel).name;
        break;
      case "TAMAMLA":
        state.petals = 3;
        state.complete = true;
        message = "Büyülü Çiçek Kartı oluşturuldu.";
        break;
      default:
        return null;
    }
    this.render();
    this.note.textContent = state.complete ? message : this.instruction();
    return message;
  }

  design() {
    const { palette, form, auraLevel, growthLevel } = this.state;
    return { palette: PALETTES[palette], form: FORMS[form].id, auraLevel, growthLevel };
  }

  render() {
    const { growthLevel, petals, colored, complete } = this.state;
    const design = this.design();
    const aura = auraFor(design.auraLevel);
    const colors = design.palette.colors;
    const form = FORMS[this.state.form];
    if (this.activeForm !== design.form) {
      this.drawRing("outer", form.rings[0], 1, 0, form);
      this.drawRing("mid", form.rings[1], .74, 20, form);
      this.drawRing("inner", form.rings[2], .50, 9, form);
      this.activeForm = design.form;
    }
    this.stage.style.setProperty("--aura-opacity", aura.opacity);
    this.stage.style.setProperty("--aura-scale", aura.scale);
    const growth = growthFor(growthLevel);
    const scale = growth?.scale ?? .12;
    const { shift, bloomY } = stemGeometry(scale);
    this.stage.style.setProperty("--stem-scale", scale);
    this.stage.style.setProperty("--stem-shift", shift + "px");
    this.stage.style.setProperty("--bloom-y", bloomY + "px");
    Object.assign(this.stage.dataset, { grown: Boolean(growthLevel), growthLevel, petals, palette: colored, complete });
    PALETTE_VARS.forEach((name, index) => this.stage.style.setProperty(name, colors[index]));
    [growthLevel > 0, petals > 0, colored, complete].forEach((done, index) => {
      this.steps[index].classList.toggle("done", done);
    });
    const title = complete ? "Çiçek tamamlandı" : petals ? form.name + " · " + growth.name
      : growth ? "Filiz açtı · " + growth.name : "Tohum bekliyor";
    this.stateText.textContent = title;
    this.svg.setAttribute("aria-label", "Orman açıklığı · " + title);
    this.card.hidden = !complete;
    this.title.textContent = design.palette.name;
    this.details.textContent = complete ? designDetails(design) : "";
  }

  download() {
    if (!this.state.complete) return;
    const clone = this.svg.cloneNode(true);
    clone.setAttribute("viewBox", "0 0 640 630");
    clone.setAttribute("width", "640");
    clone.setAttribute("height", "630");
    clone.querySelector("#seed").remove();
    clone.querySelector("#bud").remove();
    const design = this.design();
    const { scale } = growthFor(design.growthLevel);
    const { shift, bloomY } = stemGeometry(scale);
    clone.querySelector("#stem").setAttribute("transform", "translate(0 " + shift + ") scale(1 " + scale + ")");
    clone.querySelector("#bloom").setAttribute("transform", "translate(320 " + bloomY + ")");
    for (const leaf of clone.querySelectorAll("[data-leaf-level]")) {
      if (Number(leaf.dataset.leafLevel) > design.growthLevel) leaf.remove();
    }
    const aura = auraFor(design.auraLevel);
    const glow = clone.querySelector("#flower-aura");
    glow.setAttribute("transform", "scale(" + (aura.scale + .09) + ")");
    glow.setAttribute("opacity", Math.min(1, aura.opacity + .15));
    const colors = design.palette.colors;
    [".petal-light", ".petal-mid", ".petal-dark", ".aura-color"].forEach((selector, index) => {
      clone.querySelectorAll(selector).forEach((stop) => stop.setAttribute("stop-color", colors[index]));
    });
    clone.append(svgElement("rect", { y: 510, width: 640, height: 120, fill: "#edf1d7" }));
    [
      ["Büyülü Çiçek Kartı", 540, 17],
      [this.title.textContent, 574, 30],
      [this.details.textContent, 604, 16],
    ].forEach(([line, y, size]) => {
      const text = svgElement("text", { x: 320, y, fill: "#25352d", "font-family": "Georgia, serif",
        "font-size": size, "text-anchor": "middle" });
      text.textContent = line;
      clone.append(text);
    });
    const content = new XMLSerializer().serializeToString(clone);
    const url = URL.createObjectURL(new Blob([content], { type: "image/svg+xml;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "buyulu-cicek-karti.svg";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15_000);
  }
}
