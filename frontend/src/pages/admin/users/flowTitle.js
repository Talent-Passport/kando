import { toObject, toText } from "./aiData";

/** Short name of a flow: the job title and company, when the AI could read them. */
export function flowTitle(flow) {
  if (!flow.job) return "Currículo sem vaga";
  const data = toObject(flow.job.normalization?.structured_data);
  const title = toText(data.job_title) ?? toText(flow.match?.job_title);
  if (!title) return "Vaga não identificada";
  const company = toText(toObject(data.job).company);
  return company ? `${title} · ${company}` : title;
}
