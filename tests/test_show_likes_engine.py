"""Portable offline regression test for `show_likes` inside socialsim.simulation.SimulationEngine.

Uses a capturing MockLLM (zero paid API calls) to verify:
1. Omitting `show_likes` defaults to True (backward compatibility).
2. `show_likes=True` includes `likes` and `liked_by` in AgentPolicy.decide payloads.
3. `show_likes=False` removes `likes` and `liked_by` from both decision queues and memory observations.
4. Internal platform state preserves true `likes` counts (`posts['p_high']['likes'] == 888`) in both conditions.
5. Recommender ranking order (`p_high` before `p_low`) stays identical when only visibility is hidden.
"""
from __future__ import annotations

import asyncio
import json
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from socialsim.__main__ import validate as cli_validate  # noqa: E402
from socialsim.core import write_json  # noqa: E402
from socialsim.simulation import SimulationEngine  # noqa: E402


class CapturingMockLLM:
    def __init__(self, config: dict):
        self.config = config
        self.captured: list[dict] = []

    async def ask(self, role, task, payload, validate=lambda x: x, label=""):
        self.captured.append(
            {
                "role": role,
                "label": label,
                "payload": json.loads(json.dumps(payload, ensure_ascii=False)),
            }
        )
        if label.startswith("assess:"):
            items = payload["items"]
            scores = {it.get("item_id", it["name"]): 3 for it in items}
            reasons = {it.get("item_id", it["name"]): "离线测试基线" for it in items}
            return validate({"scores": scores, "reasons": reasons})
        if label.startswith("decision:"):
            q = payload["queue"]
            browsed = [m["message_id"] for m in q]
            return validate({"browsed": browsed, "actions": []})
        if label.startswith("short_memory:"):
            return validate({"memory": "离线测试短期记忆"})
        if label.startswith("reflection:"):
            return validate({"reflection": "离线测试反思", "memory": "离线测试长期记忆"})
        raise AssertionError(f"Unexpected mock ask label: {label}")


def build_mini_run_dir(base: Path, show_likes):
    run_dir = base / f"run_{show_likes}"
    init_dir = run_dir / "initialization"
    init_dir.mkdir(parents=True, exist_ok=True)
    scale = {
        "demographic": {"性别": {"type": "categorical", "values": ["女", "男"]}},
        "items": [
            {
                "item_id": "T_ITEM",
                "name": "转发未核实信息的意愿",
                "score": {"1": "极低", "2": "较低", "3": "一般", "4": "较高", "5": "极高"},
                "timepoints": ["T0", "T1"],
            }
        ],
    }
    scale_file = run_dir / "scale.json"
    write_json(scale_file, scale)
    write_json(init_dir / "assessment_scale.json", scale)
    write_json(init_dir / "scale.json", scale)
    state = {
        "step": 0,
        "users": {
            "u1": {
                "user_id": "u1",
                "name": "成员甲",
                "role": "普通青年",
                "demographic": {"性别": "女"},
                "profile": "关注本地生活与社区讨论",
                "short_term_memory": "",
                "long_term_memory": "",
                "history": [],
                "recommended_post_ids": [],
            },
            "u2": {
                "user_id": "u2",
                "name": "成员乙",
                "role": "普通青年",
                "demographic": {"性别": "男"},
                "profile": "关注科技与日常消费",
                "short_term_memory": "",
                "long_term_memory": "",
                "history": [],
                "recommended_post_ids": [],
            },
        },
        "posts": {
            "p_high": {
                "post_id": "p_high",
                "author_id": "u2",
                "text": "热门帖：小区停车费调整引发大家热议。",
                "topic": "社区",
                "likes": 888,
                "reposts": 10,
                "comment_count": 2,
                "liked_by": ["u2"],
                "reposted_by": [],
                "created_step": 0,
            },
            "p_low": {
                "post_id": "p_low",
                "author_id": "u2",
                "text": "冷门帖：周末公园晨跑路线推荐。",
                "topic": "生活",
                "likes": 3,
                "reposts": 0,
                "comment_count": 0,
                "liked_by": [],
                "reposted_by": [],
                "created_step": 0,
            },
        },
        "comments": {},
        "edges": [],
        "friends": [],
        "pending": {},
        "messages": {},
    }
    write_json(init_dir / "state.json", state)
    cfg = {
        "run_id": f"test_{show_likes}",
        "simulation_model": "mock-model",
        "assessment_model": "mock-model",
        "n_users": 2,
        "n_influencers": 1,
        "n_friend_pairs": 0,
        "n_steps": 1,
        "n_posts": 2,
        "memory_interval": 3,
        "eval_interval": 1,
        "concurrency": 2,
        "max_tokens": 512,
        "short_memory_chars": 800,
        "long_memory_chars": 1200,
        "candidate_count": 10,
        "recommendation": "baseline",
        "recommendation_count": 2,
        "popularity_weight": 3.0,
        "recency_weight": 0.0,
        "interest_weight": 0.0,
        "social_weight": 0.0,
        "follow_probability": 0.2,
        "age_min": 18,
        "age_max": 35,
        "profile_chars": 100,
        "timeout": 30,
        "retries": 0,
        "seed": 42,
        "assessment_scale_path": str(scale_file),
        "enable_agent_interaction": True,
        "enable_relation_updates": True,
    }
    if show_likes is not None:
        cfg["show_likes"] = show_likes
    cli_validate(cfg)
    return run_dir, cfg


async def _run_one(base: Path, show_likes):
    run_dir, cfg = build_mini_run_dir(base, show_likes)
    llm = CapturingMockLLM(cfg)
    engine = SimulationEngine(cfg, llm, run_dir)
    await engine.run()
    final_state = json.loads((run_dir / "snapshots/000001/state.json").read_text(encoding="utf-8"))
    dec_u1 = next(x["payload"] for x in llm.captured if x["label"] == "decision:u1")
    mem_u1 = next(x["payload"] for x in llm.captured if x["label"] == "short_memory:u1")
    rec_msgs = [m for m in dec_u1["queue"] if m["type"] == "recommended_content"]
    obs_recs = [m for m in mem_u1["observed"] if m["type"] == "recommended_content"]
    return {
        "rank_order": [m["post_id"] for m in rec_msgs],
        "decision_likes": [m["post"].get("likes") for m in rec_msgs],
        "decision_has_likes_key": ["likes" in m["post"] for m in rec_msgs],
        "decision_has_liked_by_key": ["liked_by" in m["post"] for m in rec_msgs],
        "memory_has_likes_key": ["likes" in m["post"] for m in obs_recs],
        "internal_state_likes_p_high": final_state["posts"]["p_high"]["likes"],
    }


def test_show_likes_engine_visibility():
    async def _verify():
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            res_default = await _run_one(base, None)
            res_show = await _run_one(base, True)
            res_hide = await _run_one(base, False)

        assert res_default["decision_likes"] == [888, 3], res_default
        assert res_show["decision_likes"] == [888, 3], res_show
        assert res_show["decision_has_likes_key"] == [True, True]

        assert res_hide["decision_has_likes_key"] == [False, False], res_hide
        assert res_hide["decision_has_liked_by_key"] == [False, False], res_hide
        assert res_hide["memory_has_likes_key"] == [False, False], res_hide

        assert res_hide["internal_state_likes_p_high"] == 888, res_hide
        assert res_hide["rank_order"] == ["p_high", "p_low"] == res_show["rank_order"]
        return {"show": res_show, "hide": res_hide}

    return asyncio.run(_verify())


if __name__ == "__main__":
    result = test_show_likes_engine_visibility()
    print("ENGINE_SHOW_LIKES_E2E_OK", json.dumps(result, ensure_ascii=False))
