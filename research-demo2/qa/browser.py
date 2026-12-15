from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
root=Path(__file__).resolve().parents[1]
out=root/'screenshots/after'
errors=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    p=browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
    p.set_default_timeout(4000)
    p.on('pageerror',lambda err:errors.append(str(err)))
    p.on('console',lambda m:print(m.text[:250]) if m.type=='error' else None)
    def block(r):
        if r.request.method!='GET' or not r.request.url.startswith(('http://127.0.0.1:4341/','blob:','data:')):
            errors.append(r.request.method+' '+r.request.url)
            r.abort()
        else:r.continue_()
    p.route('**/*',block)
    def click(cmd):p.locator('[data-do="'+cmd+'"]:visible').first.click()
    def snap(name):
        p.wait_for_timeout(310)
        p.screenshot(path=str(out/(name+'.png')))
        print(name,p.evaluate("() => [innerWidth,innerHeight,document.body.scrollWidth,document.body.scrollHeight]"),flush=True)
    def visit(page):
        p.goto('http://127.0.0.1:4341/#'+page)
        p.wait_for_timeout(180)
    try:
        for task in sys.argv[1:]:
            if task.endswith('.py'):
                exec((root/'qa'/task).read_text())
            else:
                visit(task)
                snap(task)
    finally:
        print('errors',errors)
        browser.close()
    assert not errors
