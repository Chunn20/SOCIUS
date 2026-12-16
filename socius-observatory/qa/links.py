import io, csv, zipfile, tempfile, json
step=4 if case=='jiangxi' else 3
assert p.input_value('#timeline')==str(step)
click('view:graph')
p.locator('.web.big .node.picked .core').click()
click('layerToggle:base')
p.locator('.web.big .arc.interaction').first.dispatch_event("click")
assert '互动' in p.inner_text('dialog')
p.locator('dialog .logrow').first.click()
assert p.locator('.auditJson').count()==1
click('close')
click('view:compare')
p.locator('.syncNet').nth(1).locator('.node.picked .core').click()
assert p.locator('.parallelDetail').count()==(3 if case=='jiangxi' else 4)
assert p.input_value('#group')=='1'
click('view:feed')
p.select_option('#group','1' if case=='jiangxi' else '0')
p.locator('.post .social [data-do^="path:"]').first.click()
p.wait_for_selector('.pathSource')
click('time:0')
if case=='jiangxi':
 assert p.locator('.pathSource').count()==0
click('time:3')
click('go:analysis')
with tempfile.TemporaryDirectory() as d:
 with p.expect_download() as dl:click('download:zip')
 path=Path(d)/'pack.zip'
 dl.value.save_as(str(path))
 with zipfile.ZipFile(path) as z:
  assert z.testzip()==None
  assert json.loads(z.read('config.json'))['until']==3
  assert '基于独立合成' not in z.read('README.md').decode()
  for k in z.namelist():
   if k.endswith('.csv'):
    assert all(int(x['step'])<=3 for x in csv.DictReader(io.StringIO(z.read(k).decode('utf-8-sig'))))
print(case,'graph, group, post, time cutoff, export OK')
