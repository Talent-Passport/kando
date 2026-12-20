import { Alert, Button, Group, Modal, Stack, Text } from "@mantine/core";
import DiffView from "./DiffView";
import PlaceholderCheck from "./PlaceholderCheck";
import { SLOW_REASONING_WARNING, isSlowReasoning, reasoningLabel } from "./reasoningEffort";

// Confirmation before publishing a new active version, used both for an edit
// and for restoring an old version. Shows the diff against the active text and
// the change of reasoning level. Props: opened, title, activeText, nextText,
// activeEffort, nextEffort, check (checkPlaceholders() result for nextText),
// discardsDraft (warn that unsaved edits are lost), publishing, error,
// onConfirm, onClose.
export default function PublishModal({
  opened,
  title,
  activeText,
  nextText,
  activeEffort,
  nextEffort,
  check,
  discardsDraft,
  publishing,
  error,
  onConfirm,
  onClose,
}) {
  const blocked = check.missing.length > 0;

  return (
    <Modal opened={opened} onClose={onClose} title={title} size="xl" centered>
      <Stack gap="md">
        <Alert color="yellow" variant="light">
          A nova versão passa a valer na hora para todas as chamadas de IA que usam este
          banco. Se o backend estiver ligado ao Supabase, isso inclui produção.
        </Alert>
        {discardsDraft && (
          <Alert color="orange" variant="light">
            As alterações não publicadas no editor serão descartadas.
          </Alert>
        )}
        {isSlowReasoning(nextEffort) && (
          <Alert color="orange" variant="light">
            {SLOW_REASONING_WARNING}
          </Alert>
        )}
        <PlaceholderCheck check={check} />
        <Text size="sm">
          <Text span inherit fw={600}>
            Raciocínio:
          </Text>{" "}
          {activeEffort === nextEffort
            ? `${reasoningLabel(nextEffort)} (sem mudança)`
            : `${reasoningLabel(activeEffort)} → ${reasoningLabel(nextEffort)}`}
        </Text>
        <div>
          <Text size="sm" fw={600} mb={4}>
            {activeText ? "Mudanças no texto" : "Texto da primeira versão"}
          </Text>
          <DiffView before={activeText} after={nextText} />
        </div>
        {error && (
          <Alert color="red" title="Não foi possível publicar">
            {error}
          </Alert>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose} disabled={publishing}>
            Cancelar
          </Button>
          <Button color="indigo" onClick={onConfirm} loading={publishing} disabled={blocked}>
            Publicar
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
