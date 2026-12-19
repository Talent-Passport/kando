import { Badge, Group, Paper, Progress, Stack, Text, Title } from "@mantine/core";
import { scoreColor, toList, toNumber, toText } from "../aiData";

// Building blocks shared by the tabs of a flow. Each one renders nothing when
// its data is missing, so the panels can list every field the AI may return.

/** Titled block of a tab. */
export function Section({ title, children }) {
  return (
    <Paper withBorder radius="md" p="md" component="section">
      <Stack gap="sm">
        {title && (
          <Title order={3} fz="md">
            {title}
          </Title>
        )}
        {children}
      </Stack>
    </Paper>
  );
}

/** Label with one value beside it. */
export function Field({ label, value }) {
  const text = toText(value);
  if (text === null) return null;
  return (
    <Text size="sm" className="flow-prose">
      <Text span inherit c="dimmed">
        {label}:{" "}
      </Text>
      {text}
    </Text>
  );
}

/** Longer text, with an optional label above it. */
export function Prose({ label, value }) {
  const text = toText(value);
  if (text === null) return null;
  return (
    <div>
      {label && (
        <Text size="sm" c="dimmed">
          {label}
        </Text>
      )}
      <Text size="sm" className="flow-prose">
        {text}
      </Text>
    </div>
  );
}

/** Label above a bullet list. */
export function Bullets({ label, items }) {
  const texts = toList(items).map(toText).filter(Boolean);
  if (texts.length === 0) return null;
  return (
    <div>
      <Text size="sm" c="dimmed" mb={4}>
        {label}
      </Text>
      <ul className="flow-list">
        {texts.map((text, index) => (
          <li key={index}>{text}</li>
        ))}
      </ul>
    </div>
  );
}

/** Label above a row of tags. `empty` is shown when the list has no item. */
export function Tags({ label, items, color = "gray", empty }) {
  const texts = toList(items).map(toText).filter(Boolean);
  if (texts.length === 0 && !empty) return null;
  return (
    <div>
      <Text size="sm" c="dimmed" mb={4}>
        {label}
      </Text>
      {texts.length === 0 ? (
        <Text size="sm">{empty}</Text>
      ) : (
        <Group gap={6}>
          {texts.map((text, index) => (
            <Badge
              key={index}
              className="flow-badge"
              color={color}
              variant="light"
              tt="none"
              radius="sm"
              fw={500}
            >
              {text}
            </Badge>
          ))}
        </Group>
      )}
    </div>
  );
}

/** 0-100 score as a badge. */
export function ScoreBadge({ label, score, size = "md" }) {
  const number = toNumber(score);
  if (number === null) return null;
  return (
    <Badge color={scoreColor(number)} variant="light" tt="none" size={size}>
      {label ? `${label} ${number}` : number}
    </Badge>
  );
}

/** [name, 0-100 score] pairs as labelled bars. */
export function ScoreBars({ label, entries }) {
  const rows = entries.filter(([name, score]) => toText(name) && toNumber(score) !== null);
  if (rows.length === 0) return null;
  return (
    <div>
      <Text size="sm" c="dimmed" mb={4}>
        {label}
      </Text>
      <Stack gap={8}>
        {rows.map(([name, score], index) => (
          <div key={index}>
            <Group justify="space-between" gap="xs" wrap="nowrap" align="flex-start">
              <Text size="sm">{toText(name)}</Text>
              <Text size="sm" fw={600}>
                {score}
              </Text>
            </Group>
            <Progress
              value={score}
              color="indigo"
              size="sm"
              aria-label={`${toText(name)}: ${score}`}
            />
          </div>
        ))}
      </Stack>
    </div>
  );
}
