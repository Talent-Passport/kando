const dateTimeFormat = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
});

/** "14/12/2026, 10:32" for an ISO timestamp, or "—" when there is none. */
export function formatDateTime(isoString) {
  return isoString ? dateTimeFormat.format(new Date(isoString)) : "—";
}

/** "12.345 caracteres" */
export function formatCharCount(text) {
  return `${text.length.toLocaleString("pt-BR")} caracteres`;
}
