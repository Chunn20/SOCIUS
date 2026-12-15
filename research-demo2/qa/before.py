from playwright.sync_api import sync_playwright
from pathlib import Path
out=Path(__file__).resolve().parents[1]/'screenshots/before'
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    p=browser.new_page(viewport={'width':1440,'height':900})
    p.set_default_timeout(4500)
    p.on('pageerror',lambda err:print(err))
    def snap(name):
        p.wait_for_timeout(950)
        p.screenshot(path=str(out/(name+'.png')))
    p.goto('http://127.0.0.1:4340/')
    snap('brand')
    p.goto('http://127.0.0.1:4340/login.html')
    p.click('#fill-demo')
    p.locator('[value=researcher]').check(force=True)
    p.click('#login-submit')
    p.wait_for_selector('[data-connection]')
    snap('workspace')
    p.locator('[data-connection]').first.click()
    p.select_option('#adapter-mode','demo')
    p.click('#connection-form [type=submit]')
    p.wait_for_timeout(700)
    p.click('[data-nav=run]')
    snap('studio')
    p.click('a[href="#config"]')
    snap('design')
    browser.close()
