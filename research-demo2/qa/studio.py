visit("studio")
click('time:4')
for w,h in [(1280,800),(1920,1080),(1440,900)]:
    p.set_viewport_size({"width":w,"height":h})
    snap("studio-"+str(w))
    for el in ['.timeline','.network','.inspector','.post']:
        b=p.locator(el).first.bounding_box()
        assert b and b['y']+b['height']<=h+2,(el,b)
p.fill('#find','林语安')
assert p.locator('.member:visible').count()==1
p.fill('#find','')
click('view:graph')
snap('network')
p.locator('.netCanvas g[data-do="user:u03"]').click()
assert '顾晓峰' in p.locator('.identity').inner_text()
click('local')
click('view:parallel')
snap('parallel')
click('rate:4')
click('play')
p.wait_for_timeout(750)
click('play')
assert int(p.input_value('#timeline'))>4
click('time:0')
assert p.locator('.official').count()==0
assert p.locator('.post').count()==0
click('time:4')
click('inspectGroup:1')
click('tab:memory')
snap('memory')
click('tab:score')
click('tab:activity')
p.locator('.inside .link').first.click()
assert p.locator('dialog pre').count()>0
click('close')
p.select_option('#group','2')
assert p.locator('.official').count()==0
click('time:8')
assert p.locator('.official').count()==1
r=p.locator('#timeline').bounding_box()
p.mouse.move(r['x']+r['width']*2/3,r['y']+2)
p.mouse.down()
p.mouse.move(r['x']+r['width']/4,r['y']+2,steps=12)
p.mouse.up()
print('drag',p.input_value('#timeline'))
assert p.input_value('#timeline')=='3'
click('follow')
assert p.input_value('#timeline')=='12'
click('runs')
p.wait_for_selector('dialog #runfiles')
snap('records')
click('close')
