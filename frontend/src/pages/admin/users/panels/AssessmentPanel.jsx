import { Alert, Badge, Group, SimpleGrid, Stack, Text } from "@mantine/core";
import { formatDateTime } from "../../format";
import { labelOf, toList, toObject, toText } from "../aiData";
import { Bullets, Field, Prose, ScoreBadge, ScoreBars, Section, Tags } from "./parts";

const listOfObjects = (value) => toList(value).map(toObject);

// Criteria graded on every answer and again in the overall result.
function Criteria({ evaluation }) {
  return (
    <Group gap={6}>
      <ScoreBadge label="Conhecimento técnico" score={evaluation.technical_knowledge} />
      <ScoreBadge label="Clareza" score={evaluation.explanation_clarity} />
      <ScoreBadge label="Profundidade" score={evaluation.conceptual_depth} />
    </Group>
  );
}

function Grading({ grading }) {
  // One answer can fail to be graded while the others succeed.
  const error = toText(grading.error);
  if (error) {
    return (
      <Alert color="red" title="A IA não conseguiu corrigir esta resposta">
        {error}
      </Alert>
    );
  }

  const evaluation = toObject(grading.evaluation);
  const evidence = listOfObjects(evaluation.skills).flatMap((skill) =>
    toList(skill.evidence).map((item) => `${toText(skill.name) ?? "Habilidade"}: ${toText(item)}`),
  );
  return (
    <Stack gap="sm">
      <Criteria evaluation={evaluation} />
      <Prose label="Feedback" value={evaluation.feedback} />
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
        <Bullets label="Pontos fortes" items={evaluation.strengths} />
        <Bullets label="Pontos a melhorar" items={evaluation.weaknesses} />
      </SimpleGrid>
      <Bullets label="Trechos usados como evidência" items={evidence} />
    </Stack>
  );
}

function Question({ number, question, answer, grading }) {
  const difficulty = labelOf(question.difficulty);
  return (
    <Section>
      <Group justify="space-between" gap="xs">
        <Text fw={600}>Questão {number}</Text>
        <Group gap={6}>
          {difficulty && (
            <Badge color="gray" variant="light" tt="none">
              {difficulty}
            </Badge>
          )}
          <ScoreBadge label="Nota" score={toObject(grading?.evaluation).score} />
        </Group>
      </Group>
      <Prose value={question.prompt} />
      <Tags label="Habilidades avaliadas" items={question.evaluated_skills} />
      <Prose label="Critério de avaliação" value={question.evaluation_criteria} />
      {answer !== undefined && (
        <div className="flow-answer">
          <Prose label="Resposta da pessoa" value={toText(answer) ?? "Em branco"} />
        </div>
      )}
      {grading && <Grading grading={grading} />}
    </Section>
  );
}

export default function AssessmentPanel({ flow }) {
  const { assessment, result } = flow;
  if (!assessment?.success) return null;

  const data = toObject(assessment.structured_data);
  const challenge = toObject(data.challenge);
  const resultData = toObject(result?.structured_data);
  const overall = toObject(toObject(resultData.aggregation).evaluation);
  const answers = new Map(listOfObjects(result?.answers).map((item) => [item.id, item.answer ?? ""]));
  const gradings = new Map(listOfObjects(resultData.evaluations).map((item) => [item.id, item]));
  // Questions are numbered across blocks, as the person saw them.
  let number = 0;
  const blocks = listOfObjects(data.blocks).map((block) => ({
    topic: toText(block.topic),
    questions: listOfObjects(block.questions).map((question) => ({ question, number: ++number })),
  }));

  return (
    <Stack gap="md">
      <Section title={toText(challenge.title) ?? "Simulado"}>
        <Field label="Área" value={challenge.technical_area} />
        <Field label="Dificuldade" value={labelOf(challenge.overall_difficulty)} />
        <Field label="Questões" value={number} />
        <Field label="Gerado em" value={formatDateTime(assessment.created_at)} />
      </Section>

      {result?.success && (
        <Section title="Resultado geral">
          <Group gap="xs">
            <ScoreBadge label="Nota" score={result.score} size="lg" />
          </Group>
          <Criteria evaluation={overall} />
          <Prose label="Feedback" value={overall.feedback} />
          <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
            <ScoreBars
              label="Nota por habilidade"
              entries={listOfObjects(overall.skills).map((skill) => [skill.name, skill.score])}
            />
            <Stack gap="sm">
              <Bullets label="Pontos fortes" items={overall.strengths} />
              <Bullets label="Pontos a melhorar" items={overall.weaknesses} />
            </Stack>
          </SimpleGrid>
        </Section>
      )}

      {blocks.map((block, index) => (
        <Stack key={index} gap="sm">
          <Text fw={600} c="dimmed">
            {block.topic ?? `Bloco ${index + 1}`}
          </Text>
          {block.questions.map((item) => (
            <Question
              key={item.number}
              number={item.number}
              question={item.question}
              answer={answers.get(item.question.id)}
              grading={gradings.get(item.question.id)}
            />
          ))}
        </Stack>
      ))}
    </Stack>
  );
}
