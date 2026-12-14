import { Badge, Group, Stack, Text } from "@mantine/core";

// Chips for the variables of a prompt text, from checkPlaceholders():
// green = present, red = missing (publishing is blocked), yellow = unknown
// (sent to the AI literally). Props: check ({ present, missing, unknown }).
export default function PlaceholderCheck({ check }) {
  const { present, missing, unknown } = check;
  if (!present.length && !missing.length && !unknown.length) {
    return (
      <Text size="sm" c="dimmed">
        Este prompt não recebe variáveis do código.
      </Text>
    );
  }

  return (
    <Stack gap={6}>
      <Group gap={6}>
        <Text size="sm" fw={600}>
          Variáveis:
        </Text>
        {present.map((name) => (
          <Badge key={name} color="green" variant="light" tt="none" title="Presente no texto">
            ${name}
          </Badge>
        ))}
        {missing.map((name) => (
          <Badge key={name} color="red" variant="filled" tt="none" title="Falta no texto">
            ${name}
          </Badge>
        ))}
        {unknown.map((name) => (
          <Badge key={name} color="yellow" variant="light" tt="none" title="O código não preenche">
            ${name}
          </Badge>
        ))}
      </Group>
      {missing.length > 0 && (
        <Text size="xs" c="red.8">
          Faltam variáveis que o código preenche. Sem elas, a IA recebe o texto
          {" "}
          {missing.map((name) => `$${name}`).join(", ")} no lugar do conteúdo, por isso
          a publicação fica bloqueada.
        </Text>
      )}
      {unknown.length > 0 && (
        <Text size="xs" c="yellow.9">
          O código não preenche {unknown.map((name) => `$${name}`).join(", ")}: esse
          texto vai literalmente para a IA. Para escrever um cifrão, use $$.
        </Text>
      )}
    </Stack>
  );
}
