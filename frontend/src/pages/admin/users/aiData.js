// Helpers for showing JSON written by the AI. Its shape is only a convention,
// so a missing field or an object where a text was expected must not break
// the page (React throws when asked to render a plain object).

/** The value as displayable text, or null when there is nothing to show. */
export function toText(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

/** The value as an array; anything else becomes an empty one. */
export function toList(value) {
  return Array.isArray(value) ? value.filter((item) => item !== null && item !== undefined) : [];
}

/** The value as a plain object; anything else becomes an empty one. */
export function toObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

/** The value as a finite number, or null. */
export function toNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

const LABELS = {
  // seniority and proficiency
  junior: "Júnior",
  mid_level: "Pleno",
  senior: "Sênior",
  expert: "Especialista",
  beginner: "Iniciante",
  intermediate: "Intermediário",
  advanced: "Avançado",
  // question difficulty
  easy: "Fácil",
  medium: "Média",
  hard: "Difícil",
  // work model
  remote: "Remoto",
  hybrid: "Híbrido",
  onsite: "Presencial",
  // education
  technical: "Técnico",
  undergraduate: "Graduação",
  postgraduate: "Pós-graduação",
  // skill category
  language: "Linguagens",
  framework: "Frameworks",
  library: "Bibliotecas",
  biblioteca: "Bibliotecas",
  methodology_or_concept: "Metodologias e conceitos",
  database: "Bancos de dados",
  cloud: "Nuvem",
  tool: "Ferramentas",
  other: "Outras",
  // study resources
  certification: "Certificação",
  project_practice: "Projeto prático",
  documentation: "Documentação",
  course: "Curso",
  curso: "Curso",
};

/** Portuguese label of a value from a fixed list; unknown values are kept. */
export function labelOf(value) {
  const text = toText(value);
  return text && Object.hasOwn(LABELS, text) ? LABELS[text] : text;
}

/** 0.85 -> "85%" for the 0-1 confidences the AI reports. */
export function confidencePercent(value) {
  const number = toNumber(value);
  return number === null ? null : `${Math.round(number * 100)}%`;
}

/** Mantine color of a 0-100 score. */
export function scoreColor(score) {
  if (score >= 70) return "teal";
  return score >= 40 ? "orange" : "red";
}
