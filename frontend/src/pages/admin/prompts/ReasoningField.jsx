import { Alert, Select, Stack } from "@mantine/core";
import { REASONING_LEVELS, SLOW_REASONING_WARNING, isSlowReasoning } from "./reasoningEffort";

// Picker for how much the AI reasons before answering with this prompt.
// Props: value (a REASONING_LEVELS value), onChange(value).
export default function ReasoningField({ value, onChange }) {
  return (
    <Stack gap="sm">
      <Select
        label="Raciocínio"
        description="Quanto a IA pensa antes de responder. Menos raciocínio é mais rápido e mais barato, mas pode piorar o resultado. No Haiku 5.5, o padrão equivale ao Médio."
        data={REASONING_LEVELS}
        value={value}
        onChange={onChange}
        allowDeselect={false}
        maxDropdownHeight={300}
        styles={{ wrapper: { maxWidth: 260 } }}
      />
      {isSlowReasoning(value) && (
        <Alert color="orange" variant="light">
          {SLOW_REASONING_WARNING}
        </Alert>
      )}
    </Stack>
  );
}
