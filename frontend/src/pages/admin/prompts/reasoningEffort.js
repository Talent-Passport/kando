// Reasoning levels of a prompt, with the values of Prompt.ReasoningEffort in
// the backend. An empty value sends nothing: the model uses its own default.
export const REASONING_LEVELS = [
  { value: "", label: "Padrão do modelo" },
  { value: "none", label: "Desligado" },
  { value: "low", label: "Baixo" },
  { value: "medium", label: "Médio" },
  { value: "high", label: "Alto" },
  { value: "xhigh", label: "Muito alto" },
  { value: "max", label: "Máximo" },
];

const SLOW_LEVELS = ["high", "xhigh", "max"];

export const SLOW_REASONING_WARNING =
  "Neste nível a IA demora mais. Se a chamada passar do limite de 60 segundos (30 na correção das respostas), a etapa pode falhar para o usuário.";

/** Name of a level for the screen; an unknown value is shown as it came. */
export function reasoningLabel(value) {
  return REASONING_LEVELS.find((level) => level.value === (value ?? ""))?.label ?? value;
}

/** True for the levels that can hit the time limit of an AI call. */
export function isSlowReasoning(value) {
  return SLOW_LEVELS.includes(value);
}
