"""The AI advisor must use the calculator and finish its answer (DeepSeek did neither in forced JSON mode)."""

import json

import httpx
import openai
import pytest

from backend.agent import advisor_agent


def run(monkeypatch, replies: list[dict], **ask) -> tuple[dict, list[dict]]:
    sent: list[dict] = []

    def handler(req: httpx.Request) -> httpx.Response:
        sent.append(json.loads(req.content))
        msg = {"role": "assistant", **replies[min(len(sent), len(replies)) - 1]}
        return httpx.Response(200, json={"id": "x", "object": "chat.completion", "created": 1, "model": "m", "choices": [
            {"index": 0, "finish_reason": "tool_calls" if "tool_calls" in msg else "stop", "message": msg}]})

    real = openai.AsyncOpenAI
    monkeypatch.setattr(openai, "AsyncOpenAI", lambda **k: real(**k, http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler))))
    monkeypatch.setenv("OPENCODE_API_KEY", "test")
    monkeypatch.setenv("AI_PROVIDER", "opencode")
    return advisor_agent.ask_advisor("Is khichuri a complete protein?", **ask), sent


CALL = {"content": None, "tool_calls": [{"id": "a", "type": "function", "function": {"name": "dish_quality", "arguments": "{}"}}]}


def say(text: str) -> dict:
    return {"content": json.dumps({"answer": text})}


@pytest.mark.parametrize("stall", ["", "Let me pull the numbers for you now."])
def test_stalling_reply_is_sent_back_until_the_tools_are_used(monkeypatch, stall):
    r, sent = run(monkeypatch, [say(stall), CALL, say("Khichuri is 95% complete; add soya chunks.")])
    assert r["model"] and r["tools_called"] == ["dish_quality"]
    assert "95%" in r["advice"]["answer"]
    assert all("response_format" not in b for b in sent)


def test_invented_numbers_fall_back_to_the_calculator(monkeypatch):
    r, _ = run(monkeypatch, [say("Khichuri is about 80% complete, I think.")])
    assert r["model"] is None and "95%" in r["advice"]["answer"]


@pytest.mark.parametrize("q", ["I have kidney disease, how much dal can I eat?", "আমার কিডনি রোগ, কতটা ডাল খেতে পারি?", "বাবার ডায়ালাইসিস চলছে, প্রোটিন কত লাগবে?"])
def test_kidney_questions_never_reach_the_ai_and_get_no_amounts(monkeypatch, q):
    monkeypatch.setattr(advisor_agent, "_agent", lambda: pytest.fail("asked the AI"))
    a = advisor_agent.ask_advisor(q)["advice"]
    assert not any(ch.isdigit() for ch in a["answer"])
    assert a["protein_g_per_day"] is None and not a["foods"]


REPORT = advisor_agent.PhotoReport(foods=["m_khichuri"], need_pct={"iron": 20, "calcium": 28}, low=["iron", "calcium"])


@pytest.mark.parametrize("wrong", [
    "Good plate. Nothing else is really missing from this meal.", "This is a fully balanced meal for you.", "এই খাবারে কোনো কিছুর ঘাটতি নেই, চিন্তা করবেন না।",
    "Iron is low: it gives only 45% of the day's need."])
def test_an_answer_that_disagrees_with_the_photo_report_is_sent_back(monkeypatch, wrong):
    good = "Iron is low at 20% and calcium at 28%, so it is not fully balanced. Add shak and milk."
    r, sent = run(monkeypatch, [say(wrong), say(good)], image=(b"\x89PNG", "image/png"), report=REPORT)
    assert r["advice"]["answer"] == good and r["model"] and len(sent) == 2
    assert "iron 20%, calcium 28%" in json.dumps(sent[0])
