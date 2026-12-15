# Play the deliverable locally through a page-scoped test route only.
p.route('**/qa-demo.webm',lambda route:route.fulfill(path=str(root/'demo.webm'),content_type='video/webm'))
visit('brand')
p.set_content('<video muted src="http://127.0.0.1:4341/qa-demo.webm" autoplay></video>')
p.wait_for_function("document.querySelector('video').currentTime>0.3")
size=p.locator('video').evaluate('(v)=>[v.videoWidth,v.videoHeight]')
assert size==[1440,900],size
print('WebM playback OK',size)
