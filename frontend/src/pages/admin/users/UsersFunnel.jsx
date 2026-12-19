import { Paper, Stack, Text, Tooltip, VisuallyHidden } from "@mantine/core";

// How many users completed each stage at least once (see buildFunnel).
export default function UsersFunnel({ stages }) {
  const total = stages[0].count;

  return (
    <Paper withBorder radius="md" p="md" component="section" aria-label="Conclusões por etapa">
      <Stack gap="sm">
        <div>
          <Text fw={600}>Conclusões por etapa</Text>
          <Text size="sm" c="dimmed">
            Pessoas que concluíram cada etapa pelo menos uma vez. As etapas são contadas separadamente.
          </Text>
        </div>
        <ol className="users-funnel">
          {stages.map((stage) => {
            const share = total ? Math.round((stage.count / total) * 100) : 0;
            const shareText = `${stage.count} de ${total} pessoas (${share}%)`;
            return (
              <Tooltip
                key={stage.key}
                label={shareText}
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
