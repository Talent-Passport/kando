import { Paper, Stack, Text, Tooltip, VisuallyHidden } from "@mantine/core";

// How many users completed each stage at least once (see buildFunnel).
export default function UsersFunnel({ stages }) {
  const total = stages[0].count;

  return (
    <Paper withBorder radius="md" p="md" component="section" aria-label="Funil de usuários">
      <Stack gap="sm">
        <div>
          <Text fw={600}>Até onde as pessoas chegaram</Text>
          <Text size="sm" c="dimmed">
            Quantas pessoas concluíram cada etapa pelo menos uma vez.
          </Text>
        </div>
        <ol className="users-funnel">
          {stages.map((stage, index) => {
            const share = total ? Math.round((stage.count / total) * 100) : 0;
            const lost = index > 0 ? stages[index - 1].count - stage.count : 0;
            const shareText = `${stage.count} de ${total} pessoas (${share}%)`;
            return (
              <Tooltip
                key={stage.key}
                label={lost > 0 ? `${shareText}, ${lost} a menos que na etapa anterior` : shareText}
                position="top-start"
              >
                <li className="users-funnel__row">
                  <span>{stage.label}</span>
                  <span className="users-funnel__track">
                    <span className="users-funnel__bar" style={{ width: `${share}%` }} />
                    <span className="users-funnel__count">{stage.count}</span>
                    <VisuallyHidden>
                      de {total} pessoas ({share}%)
                    </VisuallyHidden>
                  </span>
                </li>
              </Tooltip>
            );
          })}
        </ol>
      </Stack>
    </Paper>
  );
}
