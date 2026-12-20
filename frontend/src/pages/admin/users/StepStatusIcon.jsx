import { CheckCircle, CircleDashed, XCircle } from "@phosphor-icons/react";
import { VisuallyHidden } from "@mantine/core";

const STATUS = {
  done: { Icon: CheckCircle, label: "concluída" },
  failed: { Icon: XCircle, label: "falhou" },
  pending: { Icon: CircleDashed, label: "pendente" },
};

// State of one step: shape and color for the eyes, text for screen readers.
export default function StepStatusIcon({ status, size = 16 }) {
  const { Icon, label } = STATUS[status];
  return (
    <span className={`step-status step-status--${status}`}>
      <Icon size={size} weight={status === "pending" ? "regular" : "fill"} aria-hidden />
      <VisuallyHidden>{label}:{" "}</VisuallyHidden>
    </span>
  );
}
