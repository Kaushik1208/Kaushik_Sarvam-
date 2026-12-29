import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 pages=[]
 for n in ['Kaushik','Ammamma','Other']:
  pg=b.new_page(viewport={'width':1440,'height':900})
  pg.on('pageerror',lambda e: print('JS error:',e))
  pg.set_default_timeout(8000)
  pg.goto(os.getenv('ROOTS_TEST_URL', 'http://localhost:8344'))
  pg.locator('input[name=name]').fill(n)
  pg.locator('input[name=password]').fill('test-pass')
  pg.get_by_text('Join family').click()
  pg.locator('.contact').first.wait_for()
  pages.append(pg)
 a,r,x=pages
 a.locator('.contact').filter(has_text='Ammamma').click()
 r.locator('.contact').filter(has_text='Kaushik').click()
 r.get_by_label('Read in',exact=True).select_option('te-IN')
 r.get_by_text('Auto translate',exact=True).click()
 a.get_by_label('Write in',exact=True).select_option('te-IN')
 a.locator('.compose textarea').fill('How are you?')
 a.get_by_title('Send',exact=True).click()
 r.locator('.converted').get_by_text('ఎలా ఉన్నావు?',exact=False).wait_for()
 assert 'How are you?' not in x.locator('body').inner_text()
 print('PASS: private messages and automatic translation despite incorrect source label')

 a.get_by_label('Read in',exact=True).select_option('te-IN')
 a.get_by_text('Auto translate',exact=True).click()
 a.locator('.converted').get_by_text('ఎలా ఉన్నావు?',exact=False).wait_for()
 r.get_by_text('More shortcuts',exact=True).click()
 r.route('**/chat/sync?*', lambda route: route.abort())
 r.get_by_text('Connection lost. Reconnecting automatically…').wait_for()
 print('PASS: own messages translate and network error shown')
 for w,h in [(3840,1800),(2560,1440),(1440,900),(390,844),(320,740),(390,420)]:
  r.set_viewport_size({'width':w,'height':h})
  print('layout', w, r.evaluate('''() => ({width:document.documentElement.scrollWidth, inner:innerWidth, font:getComputedStyle(document.querySelector(".thread article")).fontSize, chat:document.querySelector(".conversation").getBoundingClientRect().toJSON(), composer:document.querySelector(".compose").getBoundingClientRect().toJSON()})'''))
  assert r.evaluate('document.documentElement.scrollWidth <= innerWidth')
  assert r.locator('.compose textarea').is_visible()
  assert r.evaluate('document.querySelector(".compose").getBoundingClientRect().bottom <= innerHeight')
  assert r.evaluate('document.querySelector(".compose").getBoundingClientRect().top >= 0')
  assert r.evaluate('document.querySelector(".conversation").getBoundingClientRect().bottom <= innerHeight')
  assert r.get_by_title('Send',exact=True).is_visible()
  if w == 3840:
   assert r.evaluate('parseFloat(getComputedStyle(document.querySelector(".thread article")).fontSize) >= 35')
 r.unroute('**/chat/sync?*')
 r.get_by_text('Connection lost. Reconnecting automatically…').wait_for(state='hidden')
 r.set_viewport_size({'width':390,'height':844})
 normal = r.evaluate('parseFloat(getComputedStyle(document.querySelector(".thread article")).fontSize)')
 r.get_by_label('Large chat text').click()
 assert r.evaluate('parseFloat(getComputedStyle(document.querySelector(".thread article")).fontSize)') > normal

 r.get_by_title('Family tools',exact=True).click()
 r.get_by_text('Return to chats',exact=False).click()
 assert r.locator('.compose textarea').is_visible()
 print('PASS: mobile, desktop, family tools return')
 b.close()
