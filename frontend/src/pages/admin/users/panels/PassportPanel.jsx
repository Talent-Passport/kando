import { useMemo } from "react";
import { Badge, Group, SimpleGrid, Stack, Text } from "@mantine/core";
import PassportCertificate from "../../../../components/layout/PassportCertificate";
import { montarDadosPassaporte } from "../../../../services/passportService";
import { labelOf, toList, toNumber, toObject, toText } from "../aiData";
import { Bullets, Field, Prose, ScoreBadge, ScoreBars, Section, Tags } from "./parts";

const listOfObjects = (value) => toList(value).map(toObject);

function Competency({ competency }) {
  const level = labelOf(competency.proficiency_level);
  return (
    <div>
      <Group gap={6} mb={4}>
        <Text size="sm" fw={600}>
          {toText(competency.skill) ?? "Competência"}
        </Text>
        {level && (
          <Badge color="gray" variant="light" tt="none">
            {level}
          </Badge>
        )}
      </Group>
      <Bullets label="Evidências" items={competency.evidence} />
    </div>
  );
}

function SuggestedRole({ role }) {
  const percentage = toNumber(role.match_percentage);
  return (
    <Stack gap={4}>
      <Text size="sm" fw={600}>
        {toText(role.job_title) ?? "Cargo"}
        {percentage !== null && ` · ${percentage}% compatível`}
      </Text>
      <Prose value={role.rationale} />
      <Tags label="Habilidades que faltam" items={role.missing_skills} />
    </Stack>
  );
}

function describeResource(resource) {
  return [toText(resource.suggestion), labelOf(resource.type), toText(resource.related_skill)]
    .filter(Boolean)
    .join(" · ");
}

export default function PassportPanel({ flow, user }) {
  const { passport } = flow;
  // Memoized because a new object makes the certificate redraw its image.
  const certificate = useMemo(
    () => (passport?.success ? montarDadosPassaporte(passport, user.full_name) : null),
    [passport, user.full_name],
  );
  if (!passport?.success) return null;

  const profile = toObject(passport.professional_profile);
  const dashboard = toObject(passport.dashboard_summary);
  const career = toObject(passport.career_recommendations);
  const competencies = listOfObjects(profile.competencies);
  const roles = listOfObjects(career.suggested_roles);
  const resources = listOfObjects(career.suggested_resources).map(describeResource).filter(Boolean);

  return (
    <Stack gap="md">
      <Section title="Certificado que a pessoa vê">
        <div className="flow-certificate">
          <PassportCertificate dados={certificate} />
        </div>
      </Section>

      <Section title="Desempenho">
        <Group gap="xs">
          <ScoreBadge label="Geral" score={passport.overall_score} size="lg" />
          <ScoreBadge label="Técnico" score={dashboard.technical_performance} size="lg" />
          <ScoreBadge label="Compatível com a vaga" score={dashboard.job_compatibility} size="lg" />
        </Group>
        <Field label="Melhor área" value={dashboard.best_area} />
        <Prose value={dashboard.summary_feedback} />
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
          <ScoreBars
            label="Por área"
            entries={Object.entries(toObject(dashboard.performance_by_area))}
          />
          <ScoreBars
            label="Por habilidade"
            entries={Object.entries(toObject(dashboard.performance_by_skill))}
          />
        </SimpleGrid>
      </Section>

      <Section title="Perfil profissional">
        <Field label="Nível" value={labelOf(profile.overall_level)} />
        <Prose value={profile.professional_summary} />
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
          <Bullets label="Pontos fortes" items={profile.strengths} />
          <Bullets label="A desenvolver" items={profile.development_areas} />
        </SimpleGrid>
      </Section>

      {competencies.length > 0 && (
        <Section title="Competências">
          {competencies.map((competency, index) => (
            <Competency key={index} competency={competency} />
          ))}
        </Section>
      )}

      {roles.length > 0 && (
        <Section title="Cargos sugeridos">
          {roles.map((role, index) => (
            <SuggestedRole key={index} role={role} />
          ))}
        </Section>
      )}

      {resources.length > 0 && (
        <Section title="Recursos sugeridos">
          <ul className="flow-list">
            {resources.map((resource, index) => (
              <li key={index}>{resource}</li>
            ))}
          </ul>
        </Section>
      )}
    </Stack>
  );
}
