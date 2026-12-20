import { Badge, Button, Group, Modal, Stack, Tabs, Text } from "@mantine/core";
import DiffView from "./DiffView";
import { reasoningLabel } from "./reasoningEffort";
import { formatCharCount, formatDateTime } from "../format";
import "./promptAdmin.css";

// Read-only view of one version from the history, with its diff against the
// active version and a button to restore it. Props: version (a prompt row or
// null), activeText, activeEffort, onRestore(version), onClose.
export default function VersionModal({ version, activeText, activeEffort, onRestore, onClose }) {
  const effort = version?.reasoning_effort ?? "";
  const sameAsActive = version
    ? version.prompt_detail === activeText && effort === activeEffort
    : false;

  return (
    <Modal
      opened={Boolean(version)}
      onClose={onClose}
      size="xl"
      centered
      title={
        version && (
          <Group gap="xs">
            <Text fw={600}>Versão v{version.version}</Text>
            {version.is_active && (
              <Badge color="indigo" tt="none">
                ativa
              </Badge>
            )}
          </Group>
        )
      }
    >
      {version && (
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            Publicada em {formatDateTime(version.created_at)} ·{" "}
            {formatCharCount(version.prompt_detail)} · Raciocínio: {reasoningLabel(effort)}
            {effort !== activeEffort && ` (na ativa: ${reasoningLabel(activeEffort)})`}
          </Text>
          <Tabs defaultValue={version.is_active ? "text" : "diff"} color="indigo">
            <Tabs.List>
              {!version.is_active && <Tabs.Tab value="diff">Diferenças para a ativa</Tabs.Tab>}
              <Tabs.Tab value="text">Texto completo</Tabs.Tab>
            </Tabs.List>
            {!version.is_active && (
              <Tabs.Panel value="diff" pt="sm">
                <DiffView before={activeText} after={version.prompt_detail} />
              </Tabs.Panel>
            )}
            <Tabs.Panel value="text" pt="sm">
              <pre className="prompt-text">{version.prompt_detail}</pre>
            </Tabs.Panel>
          </Tabs>
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Fechar
            </Button>
            {!version.is_active && (
              <Button
                color="indigo"
                onClick={() => onRestore(version)}
                disabled={sameAsActive}
                title={sameAsActive ? "Igual à versão ativa" : undefined}
              >
                Restaurar como nova versão
              </Button>
            )}
          </Group>
        </Stack>
      )}
    </Modal>
  );
}
