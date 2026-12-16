from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
root=Path(__file__).resolve().parents[1]
mode=sys.argv[1]
base="http://127.0.0.1:4344/"
issues=[]
def click(k):
 p.locator('[data-do="'+k+'"]:visible').first.click()
 p.wait_for_timeout(120)
def snap(k):
 p.wait_for_timeout(510)
 p.mouse.move(2,2)
 p.screenshot(path=str(root/'screenshots'/f'{case}-{k}.png'),animations='disabled')
 print(case,k,flush=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for case in ('jiangxi','employment'):
  p=b.new_page(viewport={'width':1440,'height':900})
  p.set_default_timeout(8000)
  p.on('pageerror',lambda x:issues.append(str(x)))
  p.route('**/*',lambda r:r.continue_() if r.request.method=='GET' and r.request.url.startswith(base) else r.abort())
  p.goto(base+'#home')
  click('historical:'+case)
  p.wait_for_selector('#timeline')
  p.wait_for_timeout(450)
  if mode=='before':snap(mode)
  else:exec((root/'qa'/(mode+'.py')).read_text())
  p.close()
 print(issues)
 assert not issues
 b.close()
