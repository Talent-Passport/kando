import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Alert,
  Anchor,
  Badge,
  Group,
  Loader,
  Paper,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { MagnifyingGlass } from "@phosphor-icons/react";
import { getUsers } from "../../../services/adminService";
import { extractErrorMessage } from "../../../utils/errors";
import { formatDate, formatDateTime } from "../format";
import { buildFunnel, FUNNEL_STAGES, furthestStage } from "./candidateFlows";
import UsersFunnel from "./UsersFunnel";
import "./users.css";

const STAGE_OPTIONS = FUNNEL_STAGES.map(({ key, label }) => ({
  value: key,
  label: key === "cadastro" ? "Só cadastro" : label,
}));

// Lower case and without accents, so "jose" finds "José".
function normalize(text) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

// /admin/users: funnel and one row per account, from GET /users/.
export default function UserList() {
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [stageKey, setStageKey] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await getUsers();
        const byActivity = [...response.data].sort(
          (a, b) => new Date(b.last_activity_at) - new Date(a.last_activity_at),
        );
        if (!cancelled) setUsers(byActivity);
      } catch (err) {
        if (!cancelled) {
          setError(extractErrorMessage(err) || "Não foi possível carregar os usuários.");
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

  const funnel = useMemo(() => buildFunnel(users), [users]);
  const visibleUsers = useMemo(() => {
    const term = normalize(search.trim());
    return users.filter(
      (user) =>
        normalize(`${user.full_name} ${user.email}`).includes(term) &&
        (!stageKey || furthestStage(user).key === stageKey),
    );
  }, [users, search, stageKey]);

  return (
    <Stack gap="lg" maw={1100}>
      <Stack gap={4}>
        <Title order={2}>Usuários</Title>
        <Text c="dimmed">
          O que cada pessoa enviou e o que a IA respondeu, do currículo à trilha. Só leitura.
        </Text>
      </Stack>

      {error && (
        <Alert color="red" title="Erro">
          {error}
        </Alert>
      )}

      {loading && (
        <Group justify="center" py="xl">
          <Loader color="indigo" />
        </Group>
      )}

      {!loading && !error && (
        <>
          <UsersFunnel stages={funnel} />

          <Group gap="sm" align="flex-end">
            <TextInput
              label="Buscar"
              placeholder="Nome ou e-mail"
              leftSection={<MagnifyingGlass size={16} />}
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
              flex="1 1 220px"
            />
            <Select
              label="Etapa mais avançada"
              placeholder="Todas"
              data={STAGE_OPTIONS}
              value={stageKey}
              onChange={setStageKey}
              clearable
              flex="0 1 220px"
            />
          </Group>

          <Paper withBorder radius="md">
            <Table.ScrollContainer minWidth={760}>
              <Table highlightOnHover verticalSpacing="sm" horizontalSpacing="md">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Pessoa</Table.Th>
                    <Table.Th>Currículos enviados</Table.Th>
                    <Table.Th>Etapa mais avançada</Table.Th>
                    <Table.Th>Falhas</Table.Th>
                    <Table.Th>Última atividade</Table.Th>
                    <Table.Th>Cadastro</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {visibleUsers.map((user) => (
                    <Table.Tr
                      key={user.id}
                      style={{ cursor: "pointer" }}
                      onClick={() => navigate(`/admin/users/${user.id}`)}
                    >
                      <Table.Td>
                        <Anchor
                          component={Link}
                          to={`/admin/users/${user.id}`}
                          fw={600}
                          c="indigo.9"
                          onClick={(event) => event.stopPropagation()}
                        >
                          {user.full_name || user.email}
                        </Anchor>
                        <Text size="xs" c="dimmed">
                          {user.email}
                        </Text>
                      </Table.Td>
                      <Table.Td>{user.submissions_count}</Table.Td>
                      <Table.Td>{furthestStage(user).label}</Table.Td>
                      <Table.Td>
                        {user.failures_count > 0 ? (
                          <Badge color="red" variant="light" tt="none">
                            {user.failures_count}
                          </Badge>
                        ) : (
                          <Text size="sm" c="dimmed">
                            0
                          </Text>
                        )}
                      </Table.Td>
                      <Table.Td>{formatDateTime(user.last_activity_at)}</Table.Td>
                      <Table.Td>{formatDate(user.date_joined)}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
            {visibleUsers.length === 0 && (
              <Text c="dimmed" ta="center" py="lg">
                Ninguém encontrado com esses filtros.
              </Text>
            )}
          </Paper>
        </>
      )}
    </Stack>
  );
}
