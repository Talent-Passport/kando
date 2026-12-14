"""Catalog of the prompts the code calls, with the variables each one receives.

``run_prompt`` fills a prompt with ``string.Template.safe_substitute``, which
leaves a missing ``$variable`` in the text instead of failing. The admin panel
uses this catalog to show a readable name for each prompt and to refuse a new
version that drops a variable the code fills in.

Keep it in sync with the services: when a service changes its ``PROMPT_KEY`` or
the variables it passes to ``run_prompt_safe``, update the entry here too. A
test checks that every service ``PROMPT_KEY`` is listed; the variables are not
checked automatically.
"""

from dataclasses import dataclass
from string import Template


@dataclass(frozen=True)
class PromptSpec:
    """What the admin panel knows about a prompt key."""

    label: str
    description: str
    placeholders: tuple[str, ...]


PROMPT_CATALOG = {
    "job_normalization": PromptSpec(
        label="Normalização da vaga",
        description="Estrutura o texto da vaga enviada pelo candidato.",
        placeholders=("job",),
    ),
    "resume_normalization": PromptSpec(
        label="Normalização do currículo",
        description="Estrutura o currículo enviado pelo candidato.",
        placeholders=("resume",),
    ),
    "job_resume_matching_analysis": PromptSpec(
        label="Análise de compatibilidade",
        description="Compara o currículo com a vaga e calcula o matching.",
        placeholders=("resume", "job"),
    ),
    "question_generation": PromptSpec(
        label="Geração das perguntas do simulado",
        description="Cria as perguntas do simulado a partir da vaga e da senioridade.",
        placeholders=("job_title", "seniority", "skills", "requirements", "job_area"),
    ),
    "question_answer": PromptSpec(
        label="Correção das respostas",
        description="Avalia cada resposta do simulado e dá nota por skill.",
        placeholders=(
            "question",
            "evaluation_criteria",
            "seniority",
            "evaluated_skills",
            "answer",
        ),
    ),
    "talent_passport_profile": PromptSpec(
        label="Perfil do Talent Passport",
        description="Gera o resumo, os pontos fortes e as recomendações do passaporte.",
        placeholders=("resume", "matching", "evaluation"),
    ),
    "talent_passport_study_track": PromptSpec(
        label="Trilha de estudo",
        description="Escreve a trilha de estudo a partir da trilha base calculada.",
        placeholders=("job_title", "seniority", "base_track"),
    ),
}


def placeholders_in(text):
    """Return the variable names ``run_prompt`` would fill in ``text``.

    Uses the same rules as ``string.Template``: ``$name`` and ``${name}`` count,
    the ``$$`` escape does not.
    """
    return set(Template(text).get_identifiers())


def missing_placeholders(prompt_key, text):
    """Return, in catalog order, the variables of ``prompt_key`` absent from ``text``.

    Keys that are not in the catalog have nothing to check and return ``[]``.
    """
    spec = PROMPT_CATALOG.get(prompt_key)
    if spec is None:
        return []
    found = placeholders_in(text)
    return [name for name in spec.placeholders if name not in found]
