import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../components/layout/Header";
import { gradeAnswers, listAssessments } from "../services/simulationService";
import { waitForQuestions } from "../utils/uploadTracker";
import { toast } from "react-hot-toast";
import "./SimulationQuestions.css";
import LoadingOverlay from "../components/ui/LoadingOverlay";
import SimulationModal from "../components/layout/SimulationModal";

const MIN_LENGTH = 120;
const MAX_LENGTH = 1700;

function getQuestionTopic(question) {
  return question.topic ?? question.evaluated_skills?.[0] ?? "";
}

export default function SimulationQuestions() {
  const [assessmentId, setAssessmentId] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [questionText, setQuestionText] = useState("");
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const navigate = useNavigate();

  function getTextError(value) {
    if (value.trim() === "") {
      return "";
    } else if (value.trim().length < MIN_LENGTH) {
      return `Resposta muito curta. Mínimo de ${MIN_LENGTH} caracteres.`;
    } else if (value.length > MAX_LENGTH) {
      return `Resposta muito longa. Máximo de ${MAX_LENGTH} caracteres.`;
    }
    return "";
  }

  function isTextValid(value) {
    const trimmedLength = value.trim().length;
    return trimmedLength >= MIN_LENGTH && value.length <= MAX_LENGTH;
  }

  useEffect(() => {
    let cancelled = false;

    async function fetchQuestions() {
      try {
        // If Reliability already kicked off the assessment generation, await
        // that same in-flight request instead of firing a new one.
        const pending = waitForQuestions();
        let assessmentData;

        if (pending) {
          const response = await pending;
          if (cancelled) return;
          assessmentData = response.data;
        } else {
          // Otherwise (direct link, refresh, nav from the header) fall back
          // to the most recently generated assessment on record.
          const response = await listAssessments();
          if (cancelled) return;
          const results = response.data || [];
          if (results.length === 0) {
            toast.error("Nenhum teste disponível ainda.");
            navigate("/simulation/instructions");
            return;
          }
          assessmentData = results[0];
        }

        if (!assessmentData.success) {
          toast.error(
            assessmentData.error_message || "Não foi possível gerar o teste.",
          );
          navigate("/simulation/instructions");
          return;
        }

        setAssessmentId(assessmentData.id);
        setQuestions(assessmentData.questions || []);
      } catch (error) {
        console.log(error);
        toast.error("Algo deu errado ao carregar as questões.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchQuestions();
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const currentQuestion = questions[currentIndex];
  const isLastQuestion = currentIndex === questions.length - 1;
  const isFirstQuestion = currentIndex === 0;

  // A questão atual usa o texto "ao vivo"; as outras, o que já foi salvo
  const isAnswered = (question, index) => {
    const text =
      index === currentIndex ? questionText : answers[question.id] || "";
    return isTextValid(text);
  };

  const answeredCount = questions.filter(isAnswered).length;
  const progressPercent = questions.length
    ? (answeredCount / questions.length) * 100
    : 0;

  // Salva o texto atual antes de trocar de questão (lista lateral, Anterior)
  const goToQuestion = (index) => {
    if (index === currentIndex) return;
    const updatedAnswers = { ...answers, [currentQuestion.id]: questionText };
    setAnswers(updatedAnswers);
    setCurrentIndex(index);
    setQuestionText(updatedAnswers[questions[index].id] || "");
  };

  const handleClickBack = () => {
    if (isFirstQuestion) {
      navigate("/simulation/instructions");
      return;
    }
    goToQuestion(currentIndex - 1);
  };

  const saveAnswerAndContinue = async (answer) => {
    const updatedAnswers = { ...answers, [currentQuestion.id]: answer };
    setAnswers(updatedAnswers);

    if (isLastQuestion) {
      const formattedAnswers = Object.entries(updatedAnswers).map(
        ([questionId, answer]) => ({
          id: questionId,
          answer,
        }),
      );

      setSubmitting(true);
      try {
        await gradeAnswers(assessmentId, formattedAnswers);
      } catch (error) {
        console.log(error);
        toast.error("Algo deu errado ao enviar suas respostas.");
        return;
      } finally {
        setSubmitting(false);
      }

      localStorage.setItem("kando_simulation_completed", "true");
      window.dispatchEvent(new Event("simulation-completed"));
      setShowCompleteModal(true);
      return;
    }

    const nextIndex = currentIndex + 1;
    setCurrentIndex(nextIndex);
    setQuestionText(updatedAnswers[questions[nextIndex].id] || "");
  };

  const handleClickNext = async () => {
    if (!isTextValid(questionText)) return;
    await saveAnswerAndContinue(questionText);
  };

  const handleSkipQuestion = async () => {
    await saveAnswerAndContinue("");
  };

  if (loading || !currentQuestion) {
    return (
      <>
        <Header />
        <LoadingOverlay />
      </>
    );
  }

  const textError = getTextError(questionText);

  return (
    <>
      <Header />

      <div
        className="simulation-progress"
        role="progressbar"
        aria-label="Progresso do simulado"
        aria-valuemin={0}
        aria-valuemax={questions.length}
        aria-valuenow={answeredCount}
      >
        <div
          className="simulation-progress__fill"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <div className="simulation">
        <aside className="simulation__sidebar">
          <h1 className="simulation__title">Simulado</h1>
          <p className="simulation__count">
            {answeredCount} de {questions.length} respondidas
          </p>

          <nav className="simulation__nav" aria-label="Questões do simulado">
            {questions.map((question, index) => {
              const selected = index === currentIndex;
              const answered = isAnswered(question, index);
              const done = !selected && answered;
              const nextQuestion = questions[index + 1];
              const lineDone =
                answered &&
                nextQuestion &&
                (isAnswered(nextQuestion, index + 1) ||
                  index + 1 === currentIndex);

              return (
                <div key={question.id} className="simulation__nav-item">
                  <button
                    type="button"
                    className={[
                      "simulation__nav-row",
                      selected && "simulation__nav-row--selected",
                      done && "simulation__nav-row--done",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    aria-current={selected ? "step" : undefined}
                    onClick={() => goToQuestion(index)}
                    disabled={submitting}
                  >
                    <span className="simulation__nav-number">
                      {done ? (
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M20 6L9 17l-5-5" />
                        </svg>
                      ) : (
                        index + 1
                      )}
                    </span>
                    <span className="simulation__nav-text">
                      <span className="simulation__nav-title">
                        Questão {index + 1}
                      </span>
                      <span className="simulation__nav-topic">
                        {getQuestionTopic(question)}
                      </span>
                    </span>
                    <span className="visually-hidden">
                      {answered ? "(respondida)" : "(em aberto)"}
                    </span>
                  </button>

                  {index < questions.length - 1 && (
                    <span
                      className={`simulation__nav-line ${lineDone ? "simulation__nav-line--done" : ""}`}
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            })}
          </nav>
        </aside>

        <main className="simulation__card">
          <div className="simulation__question">
            <div className="simulation__meta">
              <span>
                Questão {currentIndex + 1} de {questions.length}
              </span>
              {getQuestionTopic(currentQuestion) && (
                <>
                  <span className="simulation__meta-dot" />
                  <span className="simulation__meta-topic">
                    {getQuestionTopic(currentQuestion)}
                  </span>
                </>
              )}
            </div>
            <h2 className="simulation__prompt">{currentQuestion.prompt}</h2>
          </div>

          <div className="simulation__answer">
            <div className="simulation__answer-header">
              <label
                htmlFor="simulation-answer"
                className="simulation__answer-label"
              >
                Sua resposta
              </label>
              <span className="simulation__answer-hint">
                Dica: explique o porquê de cada decisão.
              </span>
            </div>
            <textarea
              id="simulation-answer"
              className="simulation__textarea"
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="Comece pela visão geral e depois detalhe cada decisão…"
              maxLength={MAX_LENGTH}
            />
            <div className="simulation__answer-footer">
              <span className={textError ? "simulation__error" : ""}>
                {textError || `Mínimo de ${MIN_LENGTH} caracteres.`}
              </span>
              <span className="simulation__chars">
                {questionText.length}/{MAX_LENGTH}
              </span>
            </div>
          </div>

          <div className="simulation__actions">
            <button
              type="button"
              className="simulation__button-back"
              onClick={handleClickBack}
              disabled={submitting}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M15 18l-6-6 6-6" />
              </svg>
              {isFirstQuestion ? "Instruções" : "Anterior"}
            </button>

            <div className="simulation__actions-right">
              <button
                type="button"
                className="simulation__button-skip"
                onClick={handleSkipQuestion}
                disabled={submitting}
              >
                Pular
              </button>
              <button
                type="button"
                className="simulation__button-next"
                onClick={handleClickNext}
                disabled={!isTextValid(questionText) || submitting}
              >
                {isLastQuestion ? "Finalizar" : "Próxima"}
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </button>
            </div>
          </div>
        </main>
      </div>

      {submitting && <LoadingOverlay />}
      <SimulationModal
        openModal={showCompleteModal}
        viewResults={() => navigate("/dashboard")}
      />
    </>
  );
}
