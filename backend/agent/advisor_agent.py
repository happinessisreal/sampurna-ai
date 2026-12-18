"""Protein Advisor agent built with Pydantic AI.

A tool-calling agent answers a household's question ("4 of us, ৳1000 a week, my
son needs more protein") by calling Sampurna's own tools: protein need, the
cheapest weekly plan, live food prices and the knowledge graph. Its answer is
validated into a typed `Advice` model.

Model: the OpenAI-compatible provider configured in llm_client (OpenCode Go or
Nebius). The provider only accepts tool_choice="auto", so the typed answer is
requested as prompted JSON (PromptedOutput) instead of a forced output tool.
Without a key, a deterministic plan built from the same tools is returned.
"""

from __future__ import annotations

import os
import re
import time
from typing import Any

from pydantic import BaseModel, Field

os.environ.setdefault("PYDANTIC_AI_NO_BANNER", "1")
os.environ.setdefault("PYDANTIC_AI_NO_VERSION_CHECK", "1")  # no outbound update checks from the server

from backend.agent.llm_client import _OPENCODE_SESSION, get_foundry_status  # noqa: E402
from backend.mcp_nutrition import household_protein_need, plan_week  # noqa: E402
from backend.mcp_prices import list_food_prices  # noqa: E402


class Advice(BaseModel):
    answer: str = Field(description="Plain advice for the household, 2-5 short sentences, in the question's language")
    foods: list[str] = Field(default_factory=list, description="Foods to buy, cheapest complete protein first")
    protein_g_per_day: int | None = Field(default=None, description="Household protein need per day, grams")
    weekly_cost_bdt: int | None = Field(default=None, description="Cost of the planned week, taka")
    within_budget: bool | None = None


INSTRUCTIONS = (
    "You are Sampurna's protein advisor for families in Bangladesh. Always call the tools for numbers: "
    "household_need for protein needs, weekly_plan for the cheapest complete-protein shopping list and cost, "
    "cheapest_foods for prices and food_partners to explain which foods complete each other. Never invent prices "
    "or grams. Answer in the language of the question. Say it is general guidance, not medical advice, if health "
    "conditions come up."
)


def _tools() -> list[Any]:
    def household_need(adults: int = 0, teens: int = 0, children: int = 0, older: int = 0, pregnant: int = 0) -> dict:
        """Daily protein need (g) of a household by group."""
        return household_protein_need(adults, teens, children, older, pregnant)

    def weekly_plan(people: int, budget_bdt: float, days: int = 7, meals_per_day: int = 2) -> dict:
        """Cheapest complete-protein meal scaled to a shopping list (kg) with total cost and budget check."""
        return plan_week(people, budget_bdt, days, meals_per_day)

    def cheapest_foods(limit: int = 6) -> list[dict]:
        """Plant foods with the lowest cost per 100 g protein (shop and TCB prices, BDT/kg)."""
        return list_food_prices("protein_cost")[: max(1, min(limit, 14))]

    def food_partners(food_id: str) -> dict:
        """Which amino acid a food (e.g. white_rice, red_lentil) is short of and which foods fill the gap."""
        from backend.agent.knowledge_graph import get_graph

        p = get_graph().food_profile(food_id)
        return {"food": p["name"], "limiting": p["limiting"], "complemented_by": [c["name"] for c in p["complemented_by"]]}

    return [household_need, weekly_plan, cheapest_foods, food_partners]


def _agent():
    from openai import AsyncOpenAI
    from pydantic_ai import Agent, PromptedOutput
    from pydantic_ai.models.openai import OpenAIChatModel
    from pydantic_ai.providers.openai import OpenAIProvider

    st = get_foundry_status()
    if not st.configured or st.provider not in ("opencode", "nebius"):
        return None, None
    key = os.getenv("OPENCODE_API_KEY" if st.provider == "opencode" else "NEBIUS_API_KEY", "").strip()
    headers = {"x-opencode-session": _OPENCODE_SESSION} if st.provider == "opencode" else None
    client = AsyncOpenAI(base_url=st.resource, api_key=key, default_headers=headers, timeout=90)
    model = OpenAIChatModel(st.model, provider=OpenAIProvider(openai_client=client))
    return Agent(model, output_type=PromptedOutput(Advice), instructions=INSTRUCTIONS, tools=_tools()), st.model


_BN_DIGITS = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")


def _is_bangla(text: str) -> bool:
    return bool(re.search(r"[ঀ-৿]", text))


def _fallback(question: str) -> Advice:
    nums = [int(n) for n in re.findall(r"\d+", question.translate(str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")))]
    # "I am a student…" / "আমি একা…" with no head count means one person, not a family of four.
    solo = re.search(r"\b(i am|i'm|im|myself|alone|student)\b|আমি|একা|ছাত্র|মেস", question, re.IGNORECASE)
    people = next((n for n in nums if 1 <= n <= 50), 1 if solo else 4)
    budget = next((n for n in nums if n >= 100), 1000)
    week = plan_week(people, budget)
    need = household_protein_need(adults=people)
    if _is_bangla(question):
        from backend.core.data import load_ingredients

        bn_names = {i.name: i.name_bn for i in load_ingredients().values()}
        cost = str(week["total_cost_bdt"]).translate(_BN_DIGITS)
        verdict = (
            "আপনার বাজেটে হয়ে যাবে।"
            if week["within_budget"]
            else f"আপনার বাজেটের চেয়ে ৳{str(-week['money_left_bdt']).translate(_BN_DIGITS)} বেশি।"
        )
        answer = (
            f"{str(people).translate(_BN_DIGITS)} জনের জন্য সবচেয়ে কম খরচের সম্পূর্ণ-প্রোটিন সপ্তাহে প্রায় ৳{cost} লাগবে। "
            f"{verdict} এটি সাধারণ নির্দেশনা, চিকিৎসা পরামর্শ নয়।"
        )
        foods = [bn_names.get(n, n) for n in week["shopping_list_kg"]]
    else:
        answer = (
            f"For {'one person' if people == 1 else f'{people} people'}, the cheapest complete-protein week costs about ৳{week['total_cost_bdt']}. "
            + ("That fits your budget." if week["within_budget"] else f"That is ৳{-week['money_left_bdt']} over your budget.")
            + " This is general guidance, not medical advice."
        )
        foods = list(week["shopping_list_kg"].keys())
    return Advice(
        answer=answer,
        foods=foods,
        protein_g_per_day=need["total_g_per_day"],
        weekly_cost_bdt=week["total_cost_bdt"],
        within_budget=week["within_budget"],
    )


def ask_advisor(question: str) -> dict[str, Any]:
    t0 = time.perf_counter()
    agent, model_name = _agent()
    if agent is not None:
        try:
            res = agent.run_sync(question)
            calls = [p.tool_name for m in res.all_messages() for p in m.parts if p.part_kind == "tool-call"]
            return {"advice": res.output.model_dump(), "framework": "pydantic-ai", "model": model_name,
                    "tools_called": calls, "latency_ms": int((time.perf_counter() - t0) * 1000)}
        except Exception as exc:  # model or network failure: fall back, and say so
            err = type(exc).__name__
    else:
        err = "no AI key configured"
    return {"advice": _fallback(question).model_dump(), "framework": "pydantic-ai (deterministic fallback)",
            "model": None, "tools_called": ["weekly_plan", "household_need"], "fallback_reason": err,
            "latency_ms": int((time.perf_counter() - t0) * 1000)}
