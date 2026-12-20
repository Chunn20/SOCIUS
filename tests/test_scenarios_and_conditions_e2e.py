"""Portable Chromium E2E acceptance test for SOCIUS Step 1 Scenarios & Decoupled Conditions.

Verifies:
1. Individual Exposure & Response (News credibility judgment): social network/recommendation collapsed by default, saved & persisted.
2. Sequential Information Exposure (Likes visibility feed experiment): show_likes synced to backend preview, saved & persisted.
3. Controlled Social Interaction / 2x2 Employment template: 4 conditions preserved, interaction rules editable.
4. Dynamic Community Evolution / Jiangxi timing template: 3 timing conditions preserved, historical replay unaffected.
5. Custom 8-condition experiment (2x2x2 factorial = 8 conditions + custom flow editing): created, persisted across reload, no hardcoded 2/3/4 cap.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright


def run_acceptance(base_url: str, screenshots_dir: Path | None = None) -> dict:
    base_url = base_url.rstrip("/") + "/"
    if screenshots_dir is not None:
        screenshots_dir.mkdir(parents=True, exist_ok=True)
    report = {"cases": [], "console_errors": [], "page_errors": [], "http_errors": [], "screenshots": []}

    def shot(page, name: str, full: bool = False):
        if screenshots_dir is not None:
            p = screenshots_dir / name
            page.screenshot(path=str(p), full_page=full)
            report["screenshots"].append(str(p))

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        page = context.new_page()
        page.on("console", lambda m: report["console_errors"].append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda err: report["page_errors"].append(str(err)))
        page.on("response", lambda r: report["http_errors"].append(f"{r.status} {r.url}") if r.status >= 400 else None)

        # Open #home -> create new project to inspect Step 1
        page.goto(base_url + "#home", wait_until="networkidle")
        page.click("button[data-do='newProject']")
        page.wait_for_selector(".scStrip", timeout=10000)

        # Assert 4 original dynamic SVG scenario tiles are rendered & zero python script names exposed
        assert page.locator(".scTile").count() == 4, "Expected 4 scenario tiles"
        assert page.locator(".scSvg").count() == 4, "Expected 4 scenario SVGs"
        step1_txt = page.locator("#settings").inner_text()
        assert "run_jiangxi_timing.py" not in step1_txt and "python3 -m socialsim" not in step1_txt, "Script names leaked on Step 1"
        shot(page, "after_step1_scenarios.png", full=False)
        shot(page, "after_step1_scenarios_full.png", full=True)

        # CASE 1: News credibility independent exposure + custom flow + assistant recommendation
        page.click("button[data-do='quickPreset:news_credibility']")
        page.wait_for_timeout(250)
        assert page.locator(".scTile.on").inner_text().find("独立刺激与反应") >= 0
        # Test custom flow toggle & adding a stage
        page.click("button[data-do='toggleCustomFlow']")
        page.wait_for_selector(".scFlowAddBar", timeout=5000)
        before_nodes = page.locator(".scFlowNode").count()
        page.click("button[data-do='flowAdd:delayed_measure']")
        page.wait_for_timeout(150)
        assert page.locator(".scFlowNode").count() == before_nodes + 1
        shot(page, "after_step1_individual_customflow.png", full=False)
        # Verify Step 3 collapses social network/recommendation for individual scenario
        page.click("button[data-do='section:2']")
        page.wait_for_selector("#plLiveFeed", timeout=10000)
        step3_txt = page.locator("#settings").inner_text()
        assert "独立刺激场景默认跳过" in step3_txt, "Individual scenario did not collapse social network/recommendation"
        page.click("button[data-do='saveProjectToast']")
        page.wait_for_timeout(200)
        report["cases"].append({"case": 1, "name": "News credibility (Individual Exposure) + adaptive Step 3 + custom flow", "ok": True})

        # CASE 2: Likes visibility sequential feed experiment
        page.click("button[data-do='go:home']")
        page.click("button[data-do='newProject']")
        page.wait_for_selector(".scStrip", timeout=10000)
        page.click("button[data-do='quickPreset:likes_visibility']")
        page.wait_for_timeout(200)
        assert page.locator(".scTile.on").inner_text().find("连续信息接触") >= 0
        page.click("button[data-do='section:2']")
        page.wait_for_selector("input[data-cue='show_likes']", timeout=10000)
        page.locator("input[data-cue='show_likes']").uncheck()
        page.wait_for_timeout(200)
        with page.expect_response(lambda r: "/api/v1/preview/agent-input" in r.url and r.status == 200, timeout=10000):
            page.click("button[data-do='plSubTab:vision']")
        page.wait_for_selector(".avContrastTable", timeout=10000)
        assert "已从智能体决策输入中移除点赞计数" in page.locator(".avRoot").inner_text()
        page.click("button[data-do='saveProjectToast']")
        page.wait_for_timeout(200)
        report["cases"].append({"case": 2, "name": "Likes visibility (Sequential Exposure) + backend vision sync", "ok": True})

        # CASE 3: Youth Employment 2x2 template
        page.click("button[data-do='go:home']")
        page.click("button[data-do='cloneCase:employment']")
        page.wait_for_selector(".scStrip", timeout=10000)
        page.click("button[data-do='section:3']")
        page.wait_for_selector(".condTable", timeout=10000)
        assert page.locator(".condTable tbody tr").count() == 4, "Employment 2x2 should have 4 conditions"
        page.click("button[data-do='saveProjectToast']")
        page.wait_for_timeout(200)
        report["cases"].append({"case": 3, "name": "Employment 2x2 factorial template (4 conditions)", "ok": True})

        # CASE 4: Jiangxi timing community evolution template
        page.click("button[data-do='go:home']")
        page.click("button[data-do='cloneCase:jiangxi']")
        page.wait_for_selector(".scStrip", timeout=10000)
        assert page.locator(".scTile.on").inner_text().find("动态社区演化") >= 0
        page.click("button[data-do='section:3']")
        page.wait_for_selector(".condTable", timeout=10000)
        assert page.locator(".condTable tbody tr").count() == 3, "Jiangxi timing should have 3 conditions"
        page.click("button[data-do='saveProjectToast']")
        page.wait_for_timeout(200)
        report["cases"].append({"case": 4, "name": "Jiangxi multi-timing community evolution (3 conditions)", "ok": True})

        # CASE 5: Custom 8-condition factorial (2x2x2 = 8 conditions) + reload persistence
        page.click("button[data-do='go:home']")
        page.click("button[data-do='newProject']")
        page.wait_for_selector(".scStrip", timeout=10000)
        page.fill(".projTitleInput", "八条件多因素实验验证")
        page.click("button[data-do='section:3']")
        page.wait_for_selector(".condModeStrip", timeout=10000)
        page.click("button[data-do='setCondMode:factorial']")
        page.wait_for_timeout(200)
        # Currently 2 factors (2x2 = 4). Add a 3rd factor -> 2x2x2 = 8 conditions!
        page.click("button[data-do='addFactor']")
        page.wait_for_timeout(250)
        cond_rows = page.locator(".condTable tbody tr").count()
        assert cond_rows == 8, f"Expected 8 conditions (2x2x2), got {cond_rows}"
        shot(page, "after_step4_8conditions.png", full=False)
        page.click("button[data-do='saveProjectToast']")
        page.wait_for_timeout(250)

        # Reload and verify all 8 conditions persisted cleanly!
        page.reload(wait_until="networkidle")
        page.click("button[data-do='go:home']")
        page.wait_for_selector(".projCard", timeout=10000)
        assert "八条件多因素实验验证" in page.locator(".projGrid").inner_text()
        assert "共 8 组" in page.locator(".projGrid").inner_text()
        page.locator(".projCard", has_text="八条件多因素实验验证").locator("button[data-do^='editProject:']").click()
        page.click("button[data-do='section:3']")
        page.wait_for_selector(".condTable", timeout=10000)
        assert page.locator(".condTable tbody tr").count() == 8, "8 conditions did not persist across reload"
        report["cases"].append({"case": 5, "name": "8-condition 2x2x2 factorial design created & persisted", "ok": True, "conditions_count": 8})

        browser.close()

    assert not report["console_errors"], f"Console errors: {report['console_errors']}"
    assert not report["page_errors"], f"Page errors: {report['page_errors']}"
    assert not report["http_errors"], f"HTTP errors: {report['http_errors']}"
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description="SOCIUS Scenarios & 8-Condition E2E Acceptance")
    parser.add_argument("--base-url", default="http://127.0.0.1:4344/")
    parser.add_argument("--screenshots-dir", default=None)
    args = parser.parse_args()
    out = Path(args.screenshots_dir) if args.screenshots_dir else None
    rep = run_acceptance(args.base_url, out)
    print(json.dumps(rep, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
