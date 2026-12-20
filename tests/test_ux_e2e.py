"""Portable Chromium E2E regression suite for SOCIUS Research Observatory.

Usage:
    python3 -B tests/test_ux_e2e.py --base-url http://127.0.0.1:4344/
    python3 -B tests/test_ux_e2e.py --base-url http://127.0.0.1:4344/ --screenshots-dir /tmp/socius-shots
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path
from playwright.sync_api import sync_playwright


def run_e2e(base_url: str, screenshots_dir: Path | None = None) -> dict:
    base_url = base_url.rstrip("/") + "/"
    if screenshots_dir is not None:
        screenshots_dir.mkdir(parents=True, exist_ok=True)
    report = {"steps": [], "console_errors": [], "page_errors": [], "http_errors": [], "screenshots": []}

    def maybe_shot(page, name: str):
        if screenshots_dir is not None:
            out = screenshots_dir / name
            page.screenshot(path=str(out), full_page=False)
            report["screenshots"].append(str(out))

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1440, "height": 960})
        page = context.new_page()

        page.on("console", lambda m: report["console_errors"].append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda err: report["page_errors"].append(str(err)))
        page.on("response", lambda r: report["http_errors"].append(f"{r.status} {r.url}") if r.status >= 400 else None)

        # 1. Create new experiment from #home
        page.goto(base_url + "#home", wait_until="networkidle")
        page.wait_for_selector("button[data-do='newProject']", timeout=10000)
        page.click("button[data-do='newProject']")
        page.wait_for_selector(".collabStudio", timeout=10000)
        report["steps"].append({"step": 1, "name": "Create new experiment", "ok": True})

        # 2. Natural-language collaborative assistant + structured brief + contextual Q&A + adopt
        if page.locator("#coach[hidden]").count() > 0:
            page.click("button[data-do='coach']")
        page.wait_for_selector("#assistantInput", timeout=10000)
        nl_prompt = "我想研究社交媒体上的点赞数量是否会影响用户对未经证实信息的转发意愿，希望比较显示和隐藏点赞数量两种情况。"
        page.fill("#assistantInput", nl_prompt)
        page.click("button[data-do='sendAssistant']")
        page.wait_for_selector(".coachBrief", timeout=10000)
        coach_txt = page.locator("#coach").inner_text()
        assert "候选自变量" in coach_txt and "点赞数量可见性" in coach_txt and "保持一致" in coach_txt, "Missing structured design brief"
        page.click("button[data-do='ask:q_likes_rec']")
        page.wait_for_timeout(250)
        coach_txt2 = page.locator("#coach").inner_text()
        assert "平台内部真实点赞数" in coach_txt2, "Missing context-aware recommendation vs likes answer"
        maybe_shot(page, "01_coach_structured_nl.png")
        if page.locator("button[data-do='adopt']").count() > 0:
            page.click("button[data-do='adopt']")
            page.wait_for_timeout(250)
        report["steps"].append({"step": 2, "name": "Assistant NL structured suggestion + contextual Q&A + adopt", "ok": True})

        # 3. Select digital population (Step 2)
        page.click("button[data-do='section:1']")
        page.wait_for_selector("button[data-do='setCohortSrc:pool_cfps']", timeout=10000)
        page.click("button[data-do='setCohortSrc:pool_cfps']")
        page.wait_for_timeout(200)
        report["steps"].append({"step": 3, "name": "Select CFPS digital population", "ok": True})

        # 4. Digital Platform Environment: Dual perspective + 3-question help + toggle show_likes
        page.click("button[data-do='section:2']")
        page.wait_for_selector("#plLiveFeed", timeout=10000)
        part_feed = page.locator("#plLiveFeed").inner_text()
        assert "stim_01" not in part_feed and "分值" not in part_feed, "Participant view leaked internal tags"
        page.click("button[data-help='show_likes']")
        page.wait_for_timeout(150)
        hint_txt = page.locator("#hint-show_likes").inner_text()
        assert "控制什么" in hint_txt and "模拟变化" in hint_txt and "适用场景" in hint_txt, "3-question field help missing"
        page.click("button[data-do='plPerspective:researcher']")
        page.wait_for_timeout(200)
        res_feed = page.locator("#plLiveFeed").inner_text()
        assert "stim_01" in res_feed and "分值" in res_feed, "Researcher view missing ID/score annotations"
        page.click("button[data-do='plPerspective:participant']")
        page.wait_for_timeout(200)
        page.locator("input[data-stim='likes']").first.fill("666")
        page.wait_for_timeout(200)
        assert "666" in page.locator("#plLiveFeed").inner_text()
        page.locator("input[data-cue='show_likes']").uncheck()
        page.wait_for_timeout(250)
        assert "666" not in page.locator("#plLiveFeed").inner_text(), "Hiding likes failed in participant view"
        maybe_shot(page, "02_platform_dual_view.png")
        report["steps"].append({"step": 4, "name": "Platform Editor dual view, 3-Q help, hide likes sync", "ok": True})

        # 5. Experimental Condition Comparison Matrix
        page.click("button[data-do='plSubTab:compare']")
        page.wait_for_selector(".ccMatrixGrid", timeout=10000)
        cc_txt = page.locator(".ccWrap").inner_text()
        assert "对照组" in cc_txt and "实验组" in cc_txt and "保持一致" in cc_txt and "666" in cc_txt
        maybe_shot(page, "03_condition_comparison.png")
        report["steps"].append({"step": 5, "name": "Experimental condition comparison matrix", "ok": True})

        # 6. Readable Agent Vision Inspector + Verify likes removed in backend compiled JSON
        with page.expect_response(lambda r: "/api/v1/preview/agent-input" in r.url and r.status == 200, timeout=10000):
            page.click("button[data-do='plSubTab:vision']")
        page.wait_for_selector(".avContrastTable", timeout=10000)
        page.wait_for_timeout(300)
        av_txt = page.locator(".avRoot").inner_text()
        assert "后端规则编译预览" in av_txt and "已从智能体决策输入中移除点赞计数" in av_txt
        assert page.locator("details.avTechDetails[open]").count() == 0, "Raw JSON should be collapsed by default"
        maybe_shot(page, "04_agent_vision_readable.png")
        page.locator("details.avTechDetails summary").click()
        page.wait_for_timeout(200)
        raw_json_txt = page.locator(".avCodePre").inner_text()
        assert '"likes":' not in raw_json_txt, "Hidden likes leaked into backend JSON preview"
        report["steps"].append({"step": 6, "name": "Readable Agent Vision + likes stripped from backend JSON", "ok": True})

        # 7. Measurement Scales (custom scale upload intact)
        page.click("button[data-do='section:4']")
        page.wait_for_selector("button[data-do='pickScale']", timeout=10000)
        assert page.locator("button[data-do='scaleTemplate']").count() > 0
        report["steps"].append({"step": 7, "name": "Measurement scales & custom scale intact", "ok": True})

        # 8. 3-Tier Review + Save + Reload Persistence
        page.click("button[data-do='section:5']")
        page.wait_for_selector("button[data-do='exportActiveJson']", timeout=10000)
        rev_txt = page.locator("#settings").inner_text()
        assert "核心研究设计" in rev_txt and "模拟机制" in rev_txt and "高级技术生效值" in rev_txt
        maybe_shot(page, "05_review_three_tier.png")
        page.click("button[data-do='saveProjectToast']")
        page.wait_for_timeout(250)
        page.reload(wait_until="networkidle")
        page.click("button[data-do='go:home']")
        page.wait_for_selector("button[data-do^='editProject:']", timeout=10000)
        page.locator("button[data-do^='editProject:']").first.click()
        page.click("button[data-do='section:2']")
        page.click("button[data-do='plSubTab:feed']")
        page.wait_for_selector("input[data-cue='show_likes']", timeout=10000)
        assert not page.locator("input[data-cue='show_likes']").is_checked(), "show_likes=false did not persist"
        assert page.locator("input[data-stim='likes']").first.input_value() == "666", "likes=666 did not persist"
        report["steps"].append({"step": 8, "name": "3-tier review + save & reload persistence", "ok": True})

        # 9. Historical Jiangxi Replay + Chronological Order & Denominator Check
        page.click("button[data-do='go:home']")
        page.wait_for_selector("button[data-do='historical:jiangxi']", timeout=10000)
        page.click("button[data-do='historical:jiangxi']")
        page.wait_for_selector("#inspector", timeout=15000)
        page.wait_for_timeout(400)
        page.click("button[data-do='openHistoricalVision']")
        page.wait_for_selector("dialog[open] .avRoot", timeout=10000)
        hv_txt = page.locator("dialog[open] .avRoot").inner_text()
        assert "决策前记忆（承接 T3 结束状态，不含本轮行为）" in hv_txt
        assert "决策后记录（T4 决策完成后产生，不属于决策前输入）" in hv_txt
        m = re.search(r"推荐/通报曝光\s*(\d+)\s*条（其中已浏览\s*(\d+)\s*条）", hv_txt)
        assert m, "Missing fixed exposure/browsed counter"
        exp_n, br_n = int(m.group(1)), int(m.group(2))
        assert br_n <= exp_n, f"Denominator bug: browsed ({br_n}) > exposed ({exp_n})"
        maybe_shot(page, "06_historical_chronology_fixed.png")
        page.click("dialog[open] button[data-do='close']")
        report["steps"].append({"step": 9, "name": "Jiangxi historical replay + chronology verified", "ok": True, "exposed": exp_n, "browsed": br_n})

        # 10. Compact Validity Panel & Employment Replay
        page.click("button[data-do='go:analysis']")
        page.wait_for_selector("button[data-do='mode:validity']", timeout=10000)
        page.click("button[data-do='mode:validity']")
        page.wait_for_selector(".valCalmEmpty", timeout=10000)
        maybe_shot(page, "07_validity_compact.png")

        page.click("button[data-do='go:home']")
        page.wait_for_selector("button[data-do='historical:employment']", timeout=10000)
        page.click("button[data-do='historical:employment']")
        page.wait_for_selector("#inspector", timeout=15000)
        report["steps"].append({"step": 10, "name": "Compact Validity + Employment historical replay", "ok": True})

        browser.close()

    assert not report["console_errors"], f"Console errors: {report['console_errors']}"
    assert not report["page_errors"], f"Page errors: {report['page_errors']}"
    assert not report["http_errors"], f"HTTP errors: {report['http_errors']}"
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description="SOCIUS Chromium E2E Regression Suite")
    parser.add_argument("--base-url", default="http://127.0.0.1:4344/", help="Running SOCIUS server URL")
    parser.add_argument("--screenshots-dir", default=None, help="Optional directory to save screenshots")
    args = parser.parse_args()
    out_dir = Path(args.screenshots_dir) if args.screenshots_dir else None
    rep = run_e2e(args.base_url, out_dir)
    print(json.dumps(rep, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
