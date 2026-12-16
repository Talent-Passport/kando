import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-hot-toast";
import Header from "../components/layout/Header";
import LoadingOverlay from "../components/ui/LoadingOverlay";
import MoreItemsPopover from "../components/ui/MoreItemsPopover";
import { listMatches } from "../services/api";
import {
  createPassport,
  listPassports,
} from "../services/talentPassportService";
import { extractErrorMessage } from "../utils/errors";
import "./Dashboard.css";

const LEVEL_LABELS = {
  beginner: "Iniciante",
  intermediate: "Intermediário",
  advanced: "Avançado",
  expert: "Especialista",
  mid_level: "Pleno",
};

// A role's fit is highlighted once its match crosses the same "alta
// compatibilidade" threshold used for the overall score elsewhere in the app.
const ROLE_HIGHLIGHT_THRESHOLD = 70;

// The AI often writes ten or more strengths and study points. Past this many,
// the rest goes to a popover so the narrow column doesn't stretch the page.
const VISIBLE_FEEDBACK_LIMIT = 3;

function ScoreBar({ label, value }) {
  return (
    <div className="dashboard__score-bar">
      <span className="dashboard__score-bar-label">{label}</span>
      <div className="dashboard__score-bar-track">
        <div className="dashboard__score-bar-fill" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

// One suggested role: how well it fits, why, and what is still missing.
function SuggestedRole({ role }) {
  return (
    <div className="dashboard__role">
      <div className="dashboard__role-row">
        <div className="dashboard__role-heading">
          <span className="dashboard__role-row-title">{role.title}</span>
          {role.match !== null && (
            <div className="dashboard__role-match">
              <div className="dashboard__score-bar-track">
                <div
                  className="dashboard__score-bar-fill"
                  style={{ width: `${role.match}%` }}
                />
              </div>
              <span>{role.match}% compatível</span>
            </div>
          )}
        </div>
        <span
          className={`dashboard__role-row-fit ${role.highlight ? "dashboard__role-row-fit--highlight" : ""}`}
        >
          {role.fit}
        </span>
      </div>
      {role.missingSkills.length > 0 && (
        <div className="dashboard__role-missing">
          <span>Falta desenvolver:</span>
          {role.missingSkills.map((skill) => (
            <span key={skill} className="dashboard__role-skill">
              {skill}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// One of the two lists on the right column. `tone` is "positive" or "warning".
function FeedbackPanel({ title, icon, tone, items }) {
  const hiddenItems = items.slice(VISIBLE_FEEDBACK_LIMIT);
  const renderItem = (item) => (
    <p
      key={item}
      className={`dashboard__panel-item dashboard__panel-item--${tone}`}
    >
      {item}
    </p>
  );

  return (
    <div className="dashboard__panel dashboard__panel--compact">
      <h3 className="dashboard__panel-title">
        <i
          className={`ti ${icon} dashboard__panel-icon dashboard__panel-icon--${tone}`}
          aria-hidden="true"
        />
        {title}
      </h3>
      {items.slice(0, VISIBLE_FEEDBACK_LIMIT).map(renderItem)}
      {hiddenItems.length > 0 && (
        <MoreItemsPopover
          count={hiddenItems.length}
          title={title}
          className={`dashboard__more-button--${tone}`}
        >
          {hiddenItems.map(renderItem)}
        </MoreItemsPopover>
      )}
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(true);
  const [technicalScore, setTechnicalScore] = useState(null);
  const [matchScore, setMatchScore] = useState(null);
  const [level, setLevel] = useState(null);
  const [bestArea, setBestArea] = useState(null);
  const [summary, setSummary] = useState("");
  const [areaPerformance, setAreaPerformance] = useState([]);
  const [suggestedRoles, setSuggestedRoles] = useState([]);
  const [strengths, setStrengths] = useState([]);
  const [developmentAreas, setDevelopmentAreas] = useState([]);

  useEffect(() => {
    let cancelled = false;

    async function fetchDashboard() {
      try {
        // The latest match defines "the current comparison" - not whichever
        // passport happens to be most recent, since an older comparison may
        // already have one while this one doesn't yet.
        const matchesResponse = await listMatches();
        if (cancelled) return;
        const latestMatch = (matchesResponse.data || [])[0];
        if (!latestMatch || !latestMatch.success) return;

        const passportsResponse = await listPassports();
        if (cancelled) return;
        let passport = (passportsResponse.data || []).find(
          (item) =>
            item.resume === latestMatch.resume &&
            item.job_posting === latestMatch.job_posting,
        );

        if (!passport) {
          // No Talent Passport yet for this specific comparison - generate
          // one, since nothing else in the app triggers this generation.
          const createResponse = await createPassport(
            latestMatch.resume,
            latestMatch.job_posting,
          );
          if (cancelled) return;
          passport = createResponse.data;
        }

        if (!passport.success) {
          toast.error(
            passport.error_message ||
              "Não foi possível gerar seu Talent Passport.",
          );
          return;
        }

        const dashboardSummary = passport.dashboard_summary || {};
        const profile = passport.professional_profile || {};
        const recommendations = passport.career_recommendations || {};

        setTechnicalScore(dashboardSummary.technical_performance ?? null);
        setMatchScore(dashboardSummary.job_compatibility ?? null);
        setBestArea(dashboardSummary.best_area || null);
        setSummary(dashboardSummary.summary_feedback || "");
        setAreaPerformance(
          Object.entries(dashboardSummary.performance_by_area || {}).map(
            ([label, value]) => ({ label, value }),
          ),
        );
        setLevel(
          LEVEL_LABELS[profile.overall_level] || profile.overall_level || null,
        );
        setStrengths(profile.strengths || []);
        setDevelopmentAreas(profile.development_areas || []);
        setSuggestedRoles(
          (recommendations.suggested_roles || []).map((role) => ({
            title: role.job_title,
            fit: role.rationale,
            match: role.match_percentage ?? null,
            missingSkills: role.missing_skills || [],
            highlight: (role.match_percentage ?? 0) >= ROLE_HIGHLIGHT_THRESHOLD,
          })),
        );
      } catch (error) {
        console.log(error);
        toast.error(
          extractErrorMessage(error) ||
            "Algo deu errado ao carregar seu dashboard.",
        );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    fetchDashboard();

    return () => {
      cancelled = true;
    };
  }, []);

  if (isLoading) {
    return (
      <>
        <Header menuActive={true} />
        <LoadingOverlay />
      </>
    );
  }

  return (
    <>
      <Header menuActive={true} />
      <div className="dashboard">
        <h1 className="dashboard__title">Dashboard</h1>

        <div className="dashboard__metrics">
          <div className="dashboard__metric-card">
            <p className="dashboard__metric-card-label">Score do teste</p>
            <p className="dashboard__metric-card-value">
              {technicalScore === null ? "—" : `${technicalScore}%`}
            </p>
          </div>
          <div className="dashboard__metric-card">
            <p className="dashboard__metric-card-label">Compatibilidade da última vaga</p>
            <p className="dashboard__metric-card-value">
              {matchScore === null ? "—" : `${matchScore}%`}
            </p>
          </div>
          <div className="dashboard__metric-card">
            <p className="dashboard__metric-card-label">Nível</p>
            <p className="dashboard__metric-card-value">{level || "—"}</p>
          </div>
          <div className="dashboard__metric-card">
            <p className="dashboard__metric-card-label">Melhor área</p>
            <p className="dashboard__metric-card-value">{bestArea || "—"}</p>
          </div>
        </div>

        {summary && (
          <div className="dashboard__summary">
            <p>{summary}</p>
          </div>
        )}

        <div className="dashboard__grid">
          <div className="dashboard__column">
            <div className="dashboard__panel-area">
              <h3 className="dashboard__panel-title">Desempenho por área</h3>
              {areaPerformance.map((skill) => (
                <ScoreBar
                  key={skill.label}
                  label={skill.label}
                  value={skill.value}
                />
              ))}
            </div>

            <div className="dashboard__panel dashboard__panel--roles">
              <h3 className="dashboard__panel-title">Cargos recomendados</h3>
              <div className="dashboard__role-list">
                {suggestedRoles.map((role) => (
                  <SuggestedRole key={role.title} role={role} />
                ))}
              </div>
            </div>
          </div>

          <div className="dashboard__column">
            <FeedbackPanel
              title="Pontos fortes"
              icon="ti-check"
              tone="positive"
              items={strengths}
            />
            <FeedbackPanel
              title="Pra estudar"
              icon="ti-alert-triangle"
              tone="warning"
              items={developmentAreas}
            />
          </div>
        </div>

        <div className="dashboard__actions">
          <button className="dashboard__btn" onClick={() => navigate("/study-path")}>
            Ver trilha de estudo
            <i className="ti ti-arrow-right" aria-hidden="true" />
          </button>
          <button className="dashboard__btn" onClick={() => navigate("/talent-passport")}>
            <i className="ti ti-stamp" aria-hidden="true" />
            Ver passaporte
          </button>
        </div>
      </div>
    </>
  );
}
