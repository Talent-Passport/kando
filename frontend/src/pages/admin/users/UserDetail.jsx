import { Link, useParams } from "react-router-dom";
import { Alert, Anchor, Badge, Group, Loader, Paper, Stack, Text, Title } from "@mantine/core";
import { ArrowLeft } from "@phosphor-icons/react";
import { formatDate, formatDateTime } from "../format";
import { scoreColor, toNumber } from "./aiData";
import { FLOW_STEPS } from "./candidateFlows";
import { flowTitle } from "./flowTitle";
import StepStatusIcon from "./StepStatusIcon";
import { useUserFlows } from "./useUserFlows";
import "./users.css";

function Score({ label, value }) {
  const score = toNumber(value);
  if (score === null) return null;
  return (
    <Badge color={scoreColor(score)} variant="light" tt="none" size="lg">
      {label} {score}
    </Badge>
  );
}

function FlowCard({ userId, flow }) {
  const failures = FLOW_STEPS.filter(({ key }) => flow.steps[key].status === "failed");

  return (
    <Paper withBorder radius="md" p="md" className="flow-card">
      <Stack gap="sm">
        <Group justify="space-between" align="flex-start" gap="xs">
          <div>
            <Anchor
              component={Link}
              to={`/admin/users/${userId}/${flow.resumeId}/${flow.jobId}`}
              className="flow-card__link"
              fw={600}
              c="indigo.9"
            >
              {flowTitle(flow)}
            </Anchor>
            <Text size="sm" c="dimmed">
              Enviado em {formatDateTime(flow.submittedAt)}
            </Text>
          </div>
          <Group gap={6}>
            <Score label="Matching" value={flow.match?.success ? flow.match.overall_match_score : null} />
            <Score label="Simulado" value={flow.result?.success ? flow.result.score : null} />
          </Group>
        </Group>
        <ol className="flow-steps">
          {FLOW_STEPS.map(({ key, label }) => (
            <li key={key} className={`flow-steps__item flow-steps__item--${flow.steps[key].status}`}>
              <StepStatusIcon status={flow.steps[key].status} />
              {label}
            </li>
          ))}
        </ol>
        {failures.map(({ key, label }) => (
          <Text key={key} size="sm" c="red.8" className="flow-prose">
            {label}: {flow.steps[key].error || "falhou sem mensagem de erro."}
          </Text>
        ))}
      </Stack>
    </Paper>
  );
}

// /admin/users/:userId: the account and one card per flow.
export default function UserDetail() {
  const { userId } = useParams();
  const { user, flows, loading, error } = useUserFlows(userId);

  return (
    <Stack gap="lg" maw={1100}>
      <Anchor component={Link} to="/admin/users" size="sm" c="indigo.8">
        <Group gap={4}>
          <ArrowLeft size={14} />
          Usuários
        </Group>
      </Anchor>

      {loading && (
        <Group justify="center" py="xl">
          <Loader color="indigo" />
        </Group>
      )}

      {!loading && error && (
        <Alert color="red" title="Erro">
          {error}
        </Alert>
      )}

      {!loading && user && (
        <>
          <Stack gap={6}>
            <Title order={2}>{user.full_name || user.email}</Title>
            <Text c="dimmed">
              {user.email} · cadastro em {formatDate(user.date_joined)}
            </Text>
            <Group gap={6}>
              {user.email_verification_pending && (
                <Badge color="orange" variant="light" tt="none">
                  e-mail não confirmado
                </Badge>
              )}
              {!user.is_active && (
                <Badge color="red" variant="light" tt="none">
                  conta desativada
                </Badge>
              )}
              {user.is_staff && (
                <Badge color="indigo" variant="light" tt="none">
                  administrador
                </Badge>
              )}
            </Group>
          </Stack>

          {flows.length === 0 ? (
            <Alert color="gray" title="Nenhum envio">
              Esta pessoa ainda não enviou currículo nem vaga.
            </Alert>
          ) : (
            <Stack gap="sm">
              {flows.map((flow) => (
                <FlowCard key={flow.key} userId={userId} flow={flow} />
              ))}
            </Stack>
          )}
        </>
      )}
    </Stack>
  );
}
