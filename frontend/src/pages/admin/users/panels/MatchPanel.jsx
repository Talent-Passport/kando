import { Badge, Group, SimpleGrid, Stack } from "@mantine/core";
import { toObject } from "../aiData";
import { Bullets, Field, Prose, ScoreBadge, Section, Tags } from "./parts";

export default function MatchPanel({ flow }) {
  const { match, selfAssessment } = flow;
  const data = toObject(match?.structured_data);

  return (
    <Stack gap="md">
      {match?.success && (
        <Section title="Compatibilidade">
          <Group gap="xs">
            <ScoreBadge label="Nota" score={match.overall_match_score} size="lg" />
            <Badge
              color={match.seniority_compatible ? "teal" : "red"}
              variant="light"
              tt="none"
              size="lg"
            >
              {match.seniority_compatible ? "Senioridade compatível" : "Senioridade não compatível"}
            </Badge>
          </Group>
          <Prose value={data.score_explanation} />
        </Section>
      )}
      {selfAssessment && (
        <Section title="O que a pessoa respondeu enquanto esperava">
          <Field
            label="Quanto se sentia preparada para a vaga"
            value={`${selfAssessment.perceived_preparation_percentage}%`}
          />
          <Field
            label="A partir de quanto se candidataria"
            value={`${selfAssessment.application_threshold_percentage}%`}
          />
        </Section>
      )}
      {match?.success && (
        <>
          <Section title="Habilidades">
            <Tags label="Compatíveis" items={match.matches} color="teal" empty="Nenhuma" />
            <Tags label="Faltantes" items={match.gaps} color="red" empty="Nenhuma" />
          </Section>
          <Section title="Análise">
            <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
              <Bullets label="Pontos fortes" items={match.strengths} />
              <Bullets label="Pontos a melhorar" items={match.weaknesses} />
            </SimpleGrid>
            <Bullets label="Recomendações" items={data.recommendations} />
          </Section>
        </>
      )}
    </Stack>
  );
}
