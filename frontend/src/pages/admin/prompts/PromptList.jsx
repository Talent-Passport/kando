import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Alert, Anchor, Badge, Code, Group, Loader, Paper, Stack, Table, Text, Title } from "@mantine/core";
import { getPromptCatalog } from "../../../services/adminService";
import { extractErrorMessage } from "../../../utils/errors";
import { reasoningLabel } from "./reasoningEffort";
import { formatDateTime } from "../format";

function VersionBadge({ item }) {
  if (item.active_version) {
    return (
      <Badge color="indigo" variant="light" tt="none">
        v{item.active_version}
      </Badge>
    );
  }
  if (item.versions_count > 0) {
    return (
      <Badge color="red" variant="light" tt="none">
        sem versão ativa
      </Badge>
    );
  }
  return (
    <Badge color="gray" variant="light" tt="none">
      não cadastrado
    </Badge>
  );
}

// /admin/prompts: one row per prompt, from GET /prompts/catalog/.
export default function PromptList() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await getPromptCatalog();
        if (!cancelled) setItems(response.data || []);
      } catch (err) {
        if (!cancelled) {
          setError(extractErrorMessage(err) || "Não foi possível carregar os prompts.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Stack gap="lg" maw={1100}>
      <Stack gap={4}>
        <Title order={2}>Prompts</Title>
        <Text c="dimmed">
          Textos enviados à IA em cada etapa do fluxo e quanto ela raciocina antes de
          responder. Cada publicação cria uma versão nova e as anteriores ficam no
          histórico.
        </Text>
      </Stack>

      {error && (
        <Alert color="red" title="Erro">
          {error}
        </Alert>
      )}

      {loading ? (
        <Group justify="center" py="xl">
          <Loader color="indigo" />
        </Group>
      ) : (
        <Paper withBorder radius="md">
          <Table.ScrollContainer minWidth={880}>
            <Table highlightOnHover verticalSpacing="sm" horizontalSpacing="md">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Prompt</Table.Th>
                  <Table.Th>Versão ativa</Table.Th>
                  <Table.Th>Raciocínio</Table.Th>
                  <Table.Th>Versões</Table.Th>
                  <Table.Th>Publicada em</Table.Th>
                  <Table.Th>Variáveis</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {items.map((item) => (
                  <Table.Tr
                    key={item.key}
                    style={{ cursor: "pointer" }}
                    onClick={() => navigate(`/admin/prompts/${item.key}`)}
                  >
                    <Table.Td>
                      <Stack gap={2}>
                        <Anchor
                          component={Link}
                          to={`/admin/prompts/${item.key}`}
                          fw={600}
                          c="indigo.9"
                          onClick={(event) => event.stopPropagation()}
                        >
                          {item.label}
                        </Anchor>
                        <Group gap={6}>
                          <Text size="xs" c="dimmed" ff="monospace">
                            {item.key}
                          </Text>
                          {!item.in_catalog && (
                            <Badge size="xs" color="yellow" variant="light" tt="none">
                              fora do catálogo
                            </Badge>
                          )}
                        </Group>
                      </Stack>
                    </Table.Td>
                    <Table.Td>
                      <VersionBadge item={item} />
                    </Table.Td>
                    <Table.Td>
                      {item.active_version ? reasoningLabel(item.reasoning_effort) : "—"}
                    </Table.Td>
                    <Table.Td>{item.versions_count}</Table.Td>
                    <Table.Td>{formatDateTime(item.active_published_at)}</Table.Td>
                    <Table.Td>
                      <Group gap={4}>
                        {item.placeholders.map((name) => (
                          <Code key={name}>${name}</Code>
                        ))}
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </Paper>
      )}
    </Stack>
  );
}
