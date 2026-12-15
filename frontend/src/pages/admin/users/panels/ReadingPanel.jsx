import { SimpleGrid, Stack, Text } from "@mantine/core";
import { formatCharCount, formatDateTime } from "../../format";
import { confidencePercent, labelOf, toList, toNumber, toObject, toText } from "../aiData";
import { Bullets, Field, Prose, Section, Tags } from "./parts";

const SOURCE_LABELS = { pdf: "PDF", text: "texto colado" };

// Skills grouped by category, each with the confidence the AI gave it.
function SkillGroups({ skills }) {
  const groups = new Map();
  for (const skill of toList(skills).map(toObject)) {
    const name = toText(skill.name);
    if (!name) continue;
    const category = labelOf(skill.category) ?? "Sem categoria";
    const confidence = confidencePercent(skill.confidence_level);
    const names = groups.get(category) ?? [];
    names.push(confidence ? `${name} ${confidence}` : name);
    groups.set(category, names);
  }
  return [...groups].map(([category, names]) => (
    <Tags key={category} label={category} items={names} />
  ));
}

function ReadingQuality({ data }) {
  const metadata = toObject(data.metadata);
  return (
    <Section title="Qualidade da leitura">
      <Field label="Confiança da IA" value={confidencePercent(metadata.overall_confidence)} />
      <Tags
        label="Campos que ela não encontrou"
        items={metadata.missing_fields}
        color="orange"
        empty="Nenhum"
      />
    </Section>
  );
}

function Experience({ item }) {
  const role = toText(item.job_title) ?? "Cargo não identificado";
  const company = toText(item.company);
  const months = toNumber(item.duration_months);
  const details = [
    toText(item.period),
    months !== null && `${months} ${months === 1 ? "mês" : "meses"}`,
    item.counts_as_technical_experience
      ? "conta como experiência técnica"
      : "não conta como experiência técnica",
  ];
  return (
    <div>
      <Text size="sm" fw={600}>
        {company ? `${role} · ${company}` : role}
      </Text>
      <Text size="sm" c="dimmed">
        {details.filter(Boolean).join(" · ")}
      </Text>
      <Prose value={item.summary} />
    </div>
  );
}

function Education({ item }) {
  const details = [
    toText(item.course),
    labelOf(item.level),
    toText(item.institution),
    item.completed === true && "concluído",
    item.completed === false && "não concluído",
  ];
  return <Text size="sm">{details.filter(Boolean).join(" · ")}</Text>;
}

function ResumeReading({ data }) {
  const candidate = toObject(data.candidate);
  const years = toNumber(data.technical_experience_years);
  const experience = toList(data.professional_experience).map(toObject);
  const education = toList(data.education).map(toObject);
  const certifications = toList(data.certifications);

  return (
    <>
      <Section title="Perfil">
        <Field label="Nome" value={candidate.name} />
        <Field label="Local" value={candidate.location} />
        <Field label="Cargo desejado" value={candidate.desired_job_title} />
        <Field label="Senioridade calculada" value={labelOf(data.calculated_seniority)} />
        <Field
          label="Senioridade estimada pela IA"
          value={labelOf(candidate.llm_estimated_seniority)}
        />
        <Field
          label="Anos de experiência técnica"
          value={years === null ? null : years.toLocaleString("pt-BR")}
        />
        <Tags label="Áreas" items={data.primary_areas} />
      </Section>
      <Section title="Habilidades técnicas e confiança da IA">
        <SkillGroups skills={data.technical_skills} />
        <Tags label="Tecnologias citadas" items={data.technology_stack} />
        <Tags label="Comportamentais" items={data.soft_skills} />
      </Section>
      {experience.length > 0 && (
        <Section title="Experiência">
          {experience.map((item, index) => (
            <Experience key={index} item={item} />
          ))}
        </Section>
      )}
      {(education.length > 0 || certifications.length > 0) && (
        <Section title="Formação">
          {education.map((item, index) => (
            <Education key={index} item={item} />
          ))}
          <Bullets label="Certificações" items={certifications} />
        </Section>
      )}
    </>
  );
}

function JobReading({ data }) {
  const job = toObject(data.job);
  return (
    <>
      <Section title="Vaga">
        <Field label="Cargo" value={data.job_title} />
        <Field label="Empresa" value={job.company} />
        <Field label="Local" value={job.location} />
        <Field label="Modelo de trabalho" value={labelOf(job.work_model)} />
        <Field label="Área" value={data.job_area} />
        <Field label="Senioridade esperada" value={labelOf(data.expected_seniority)} />
      </Section>
      <Section title="Requisitos">
        <Bullets label="Obrigatórios" items={data.required_skills} />
        <Bullets label="Desejáveis" items={data.preferred_skills} />
        <Bullets label="Condições para se candidatar" items={data.eligibility_requirements} />
        <Bullets label="Responsabilidades" items={data.responsibilities} />
      </Section>
      <Section title="Tecnologias citadas">
        <SkillGroups skills={data.mentioned_technologies} />
      </Section>
    </>
  );
}

// Original text beside what the AI understood. Serves both the resume and the
// job posting, whose submissions have the same shape.
export default function ReadingPanel({ submission, kind }) {
  if (!submission) return null;
  const text = submission.extracted_text || submission.raw_text || "";
  const source = SOURCE_LABELS[submission.source] ?? submission.source;
  const { normalization } = submission;
  const data = toObject(normalization?.structured_data);
  const Reading = kind === "resume" ? ResumeReading : JobReading;

  return (
    <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
      <Stack gap="xs">
        <Text size="sm" c="dimmed">
          Texto original ({source}, {formatCharCount(text)}), enviado em{" "}
          {formatDateTime(submission.created_at)}
        </Text>
        <pre className="flow-source">{text || "Sem texto."}</pre>
      </Stack>
      {normalization?.success && (
        <Stack gap="md">
          <Reading data={data} />
          <ReadingQuality data={data} />
        </Stack>
      )}
    </SimpleGrid>
  );
}
