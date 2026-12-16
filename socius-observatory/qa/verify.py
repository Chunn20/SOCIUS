import json
j=case=='jiangxi'
runs=json.loads((root.parent/'research-demo2-round3/derived'/(case+'_historical.json')).read_text())['runs']
uid=p.inner_text('.identity small').split('·')[-1].strip()
print('uid',uid,flush=True)
click('pool')
p.wait_for_selector('#sfQ')
assert p.input_value('#sfQ')==uid
click('go:studio')
click('time:8')
click('scope:mine')
for i,r in enumerate(runs):
 p.select_option('#group',str(i))
 f=r['frames'][8]
 rows=[x for x in f['inputs'] if x['user_id']==uid and x['message']['type']!='system']
 assert p.locator('.mail').count()==len(rows)
 assert p.locator('.mail.read').count()==sum(x['browsed'] for x in rows)
 assert p.locator('.trail section').count()==9
 click('view:graph')
 assert p.locator('.big .node:not(.sourcePool)').count()==50+int(bool(j and i))
 click('view:paths')
 assert p.locator('#pathId option').count()==len(f['state']['posts'])
 click('view:compare')
 assert p.locator('.compare section').count()==len(runs)
 for k,x in enumerate(runs):
  n=sum(a['status']=='executed' for a in x['frames'][8]['actions'])
  assert p.locator('.syncStats').nth(k).locator('b').first.inner_text()==str(n)
 click('view:feed')
 print(r['groupId'],'views verified',flush=True)
p.select_option('#group','1' if j else '0')
click('tab:scores')
p.locator('#inspector .logrow').first.click()
assert '测评' in p.inner_text('dialog')
click('close')
click('tab:memory')
assert p.locator('#inspector .logrow').count()==10
click('tab:trail')
click('inbox:read')
assert not p.locator('.mail:not(.read)').count()
click('inbox:all')
p.locator('.mail .copy').first.click()
assert p.locator('dialog details').count()
click('close')
click('environment')
assert p.locator('dialog tbody tr').count()==50
assert '逐帖得分' in p.inner_text('dialog')
p.locator('dialog tbody button').nth(1).click()
assert uid not in p.inner_text('.identity')
click('view:graph')
click('layerToggle:read')
assert p.locator('.big .arc.delivery').count()
click('local')
assert p.locator('.big .node').count()<52
click('reset')
click('canvas')
assert not p.locator('#members').count()
click('canvas')
click('view:paths')
assert p.locator('.branch').count()>0
p.locator('.branch').first.click()
p.locator('.leaf .link').first.click()
assert '转发' in p.inner_text('dialog')
click('close')
click('paths:initial')
assert p.locator('.pathBody .line').count()
click('paths:actions')
click('paths:event')
click('view:compare')
click('hold:0')
click('time:9')
assert p.locator('.compare time').first.inner_text()=='T8'
click('hold:0')
click('parallel:actor')
assert p.locator('.parallelDetail').count()==len(runs)
click('parallel:env')
click('parallel:macro')
click('view:feed')
click('time:2')
click('rate:4')
click('play')
p.wait_for_function('document.querySelector("#timeline").value>=3')
click('play')
click('time:3')
assert not p.locator('.mail.broadcast').count()
p.reload()
p.wait_for_selector('.followBar')
assert p.input_value('#timeline')=='3'
click('go:analysis')
assert not p.locator('text=全周期 T0–T12').count()
p.wait_for_selector('circle[data-do^="scaleRows:"]',state='attached')
p.locator('circle[data-do^="scaleRows:"]').last.click()
assert '测评记录' in p.inner_text('dialog')
p.locator('dialog .line button').first.click()
p.wait_for_selector('.identity')
assert int(p.input_value('#timeline'))<=3
click('time:12')
click('go:analysis')
snap('analysis')
click('go:studio')
for w,h in [(1280,800),(1920,1080)]:
 p.set_viewport_size(dict(width=w,height=h))
 for view in ['feed','graph','paths','compare']:
  click('view:'+view)
  snap(view+'-'+str(w))
  for sel in ['.tools','.mainbar','.player','.scene','.focus']:
   assert p.locator(sel).evaluate('x=>x.scrollWidth<=x.clientWidth+1 && x.getBoundingClientRect().bottom<=innerHeight+1'),sel
assert not issues,issues
