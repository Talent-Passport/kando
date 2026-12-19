import { Alert, Text } from "@mantine/core";
import { labelOf, toList, toNumber, toObject, toText } from "../aiData";
import { Field, Prose, Section } from "./parts";

export default function TrackPanel({ flow }) {
  const { track } = flow;
  if (!track?.success) return null;
  const items = toList(track.items)
    .map(toObject)
    .sort((a, b) => (toNumber(a.position) ?? 0) - (toNumber(b.position) ?? 0));

  return (
    <>
      {track.error_message && (
        <Alert color="yellow" title="Trilha criada com conteúdo alternativo">
          A narrativa gerada pela IA falhou. A trilha continua disponível. Detalhes: {track.error_message}
        </Alert>
      )}
      <Section title={toText(track.title) ?? "Trilha de estudo"}>
        <Prose value={track.introduction} />
      </Section>
      {items.map((item, index) => (
        <Section key={index}>
          <Text fw={600}>
            {index + 1}. {toText(item.skill) ?? "Passo sem nome"}
          </Text>
          <Prose value={item.motivation} />
          <Field
            label={labelOf(item.resource_type) ?? "Recurso"}
            value={item.resource_suggestion}
          />
        </Section>
      ))}
    </>
  );
}
