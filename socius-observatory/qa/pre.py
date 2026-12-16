# Route the browser to a read-only snapshot of the original UI, keeping the archive API.
import tarfile
from urllib.parse import urlsplit
backup=sorted((root.parent/'.local-backups').glob('socius-pre-assistant-*.tar.gz'))[0]
with tarfile.open(backup) as tar:
 source={m.name[3:]:tar.extractfile(m).read() for m in tar if m.isfile() and m.name.endswith(('.css','.html','.mjs'))}
def original(r):
 path=urlsplit(r.request.url).path
 if path=='/':path='/research.html'
 if path in source:r.fulfill(body=source[path],content_type={'.css':'text/css','.html':'text/html','.mjs':'text/javascript'}[Path(path).suffix]+';charset=utf-8')
 else:r.fallback()
p.route(base+'**',original)
p.reload()
p.wait_for_selector('#timeline')
assert p.locator('#coach').count()==0

click('time:12')
click('go:analysis')
snap('old-results')
p.locator('.chartGrid').scroll_into_view_if_needed()
snap('old-grid')
p.locator('.chartGrid').evaluate('el=>el.scrollIntoView()')
p.locator('#paper').evaluate('el=>el.scrollTop+=390')
snap('old-grid2')
click('go:home')
click('cloneCase:'+case)
snap('old-design')
click('section:2')
snap('old-mechanism')
