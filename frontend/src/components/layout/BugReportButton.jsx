import { useState } from "react";
import Tooltip from "@mui/material/Tooltip";
import { BugIcon } from "@phosphor-icons/react";
import BugReportModal from "./BugReportModal";
import "./BugReportButton.css";

export default function BugReportButton() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Tooltip title="Encontrou um erro? Reporte aqui" arrow placement="left">
        <button
          type="button"
          className="bug-report-button"
          aria-label="Reportar um erro"
          onClick={() => setIsOpen(true)}
        >
          <BugIcon size={26} weight="bold" />
        </button>
      </Tooltip>

      <BugReportModal open={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
}
