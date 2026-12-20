import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Alert, Anchor, Button, Group, Loader, Stack, Tabs, Text, Title } from "@mantine/core";
import { ArrowLeft } from "@phosphor-icons/react";
import { formatDateTime } from "../format";
import { combinedStatus, findFlow, FLOW_STEPS } from "./candidateFlows";
import { flowTitle } from "./flowTitle";
import StepStatusIcon from "./StepStatusIcon";
import { useUserFlows } from "./useUserFlows";
import ReadingPanel from "./panels/ReadingPanel";
import MatchPanel from "./panels/MatchPanel";
import AssessmentPanel from "./panels/AssessmentPanel";
import PassportPanel from "./panels/PassportPanel";
import TrackPanel from "./panels/TrackPanel";
import "./users.css";

// One tab per part of the flow. `steps` are the flow steps it covers,
// `prompts` the ones behind its content, `record` what the raw JSON shows.
const TABS = [
  {
    value: "curriculo",
    label: "Currículo",
    steps: ["resume"],
    prompts: [{ key: "resume_normalization", label: "leitura do currículo" }],
    record: (flow) => flow.resume,
    render: (flow) => <ReadingPanel submission={flow.resume} kind="resume" />,
  },
  {
    value: "vaga",
    label: "Vaga",
    steps: ["job"],
    prompts: [{ key: "job_normalization", label: "leitura da vaga" }],
    record: (flow) => flow.job,
    render: (flow) => <ReadingPanel submission={flow.job} kind="job" />,
  },
  {
    value: "matching",
    label: "Matching",
    steps: ["match"],
    prompts: [{ key: "job_resume_matching_analysis", label: "análise de compatibilidade" }],
    record: (flow) => flow.match,
    render: (flow) => <MatchPanel flow={flow} />,
  },
  {
    value: "simulado",
    label: "Simulado",
    steps: ["assessment", "result"],
    prompts: [
      { key: "question_generation", label: "geração das perguntas" },
      { key: "question_answer", label: "correção das respostas" },
    ],
    record: (flow) => flow.assessment,
    render: (flow) => <AssessmentPanel flow={flow} />,
  },
  {
    value: "passaporte",
    label: "Passaporte",
    steps: ["passport"],
    prompts: [{ key: "talent_passport_profile", label: "perfil do passaporte" }],
    record: (flow) => flow.passport,
    render: (flow, user) => <PassportPanel flow={flow} user={user} />,
  },
  {
    value: "trilha",
    label: "Trilha",
    steps: ["track"],
    prompts: [{ key: "talent_passport_study_track", label: "trilha de estudo" }],
    record: (flow) => flow.track,
    render: (flow) => <TrackPanel flow={flow} />,
  },
];

// Why the tab is incomplete: the first of its steps that is not done.
function StepNotice({ flow, steps }) {
  const key = steps.find((step) => flow.steps[step].status !== "done");
  if (!key) return null;

  const { label } = FLOW_STEPS.find((step) => step.key === key);
  const { status, error } = flow.steps[key];
  if (status === "pending") {
    return (
      <Alert color="gray" title={`${label}: ainda não chegou aqui`}>
        Não há nada salvo desta etapa.
      </Alert>
    );
  }
  return (
    <Alert color="red" title={`${label}: a etapa falhou`}>
      <span className="flow-prose">{error || "Nenhuma mensagem de erro foi salva."}</span>
    </Alert>
  );
}

function RawJson({ record }) {
  const [opened, setOpened] = useState(false);
  if (!record) return null;
  return (
    <div>
      <Button
        variant="default"
        size="xs"
        mb="xs"
        aria-expanded={opened}
        onClick={() => setOpened(!opened)}
      >
        {opened ? "Esconder JSON completo" : "Ver JSON completo"}
      </Button>
      {opened && (
        <pre className="flow-source flow-source--json">{JSON.stringify(record, null, 2)}</pre>
      )}
    </div>
  );
}

// /admin/users/:userId/:resumeId/:jobId?etapa=<tab>: everything one flow has.
// The open tab lives in the URL so an admin can send the link to another.
export default function FlowDetail() {
  const { userId, resumeId, jobId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, flows, loading, error } = useUserFlows(userId);
  const flow = findFlow(flows, resumeId, jobId);

  // Without a tab in the URL, start where the flow broke.
  function activeTab() {
    const requested = searchParams.get("etapa");
    if (TABS.some((tab) => tab.value === requested)) return requested;
    const failed = TABS.find((tab) => combinedStatus(flow, tab.steps) === "failed");
    return (failed ?? TABS[0]).value;
  }

  return (
    <Stack gap="lg" maw={1200}>
      <Anchor component={Link} to={`/admin/users/${userId}`} size="sm" c="indigo.8">
        <Group gap={4}>
          <ArrowLeft size={14} />
          {user?.full_name || user?.email || "Voltar"}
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

      {!loading && !error && !flow && (
        <Alert color="gray" title="Envio não encontrado">
          Esta pessoa não tem um envio com este currículo e esta vaga.
        </Alert>
      )}

      {!loading && flow && (
        <>
          <Stack gap={4}>
            <Title order={2}>{flowTitle(flow)}</Title>
            <Text c="dimmed">Enviado em {formatDateTime(flow.submittedAt)}</Text>
          </Stack>

          <Tabs
            value={activeTab()}
            onChange={(value) => setSearchParams({ etapa: value }, { replace: true })}
            color="indigo"
            keepMounted={false}
          >
            <Tabs.List>
              {TABS.map((tab) => (
                <Tabs.Tab
                  key={tab.value}
                  value={tab.value}
                  leftSection={<StepStatusIcon status={combinedStatus(flow, tab.steps)} />}
                >
                  {tab.label}
                </Tabs.Tab>
              ))}
            </Tabs.List>

            {TABS.map((tab) => (
              <Tabs.Panel key={tab.value} value={tab.value} pt="md">
                <Stack gap="md">
                  <StepNotice flow={flow} steps={tab.steps} />
                  {tab.render(flow, user)}
                  <Group gap="md">
                    {tab.prompts.map((prompt) => (
                      <Anchor
                        key={prompt.key}
                        component={Link}
                        to={`/admin/prompts/${prompt.key}`}
                        size="sm"
                        c="indigo.8"
                      >
                        Prompt atual: {prompt.label}
                      </Anchor>
                    ))}
                  </Group>
                  <RawJson record={tab.record(flow)} />
                </Stack>
              </Tabs.Panel>
            ))}
          </Tabs>
        </>
      )}
    </Stack>
  );
}
