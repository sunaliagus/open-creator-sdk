"""Offline browser regression checks. Run node preview.js before this script."""
import os
from pathlib import Path
import subprocess
from playwright.sync_api import sync_playwright, expect

fixture = """
import {studio} from './studio.js'
import {createCreator} from './sdk.js'
let calls=0
global.fetch=async (_,options)=>{
  if(options.method==='GET')return Response.json({data:[{id:'test-model'}]})
  if(calls++)return new Response('',{status:403})
  return Response.json({choices:[{message:{content:'Accepted'}}]})
}
const env={OLLAMA_LOCAL:'1',GROQ_API_KEY:crypto.randomUUID(),ELEVENLABS_API_KEY:crypto.randomUUID()}
const app=studio(createCreator({env})).listen(0,'127.0.0.1',()=>console.log(app.address().port))
"""
server=subprocess.Popen(['node','--input-type=module','-e',fixture],stdout=subprocess.PIPE,text=True)
try:
    address='http://127.0.0.1:'+server.stdout.readline().strip()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROME_PATH'))
        errors=[]
        page=browser.new_page(viewport={'width':390,'height':845})
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('dialog',lambda d:d.dismiss() if 'Replace this tool' in d.message else d.accept())
        page.goto(Path('dist/index.html').resolve().as_uri())
        for key in ['affiliate','rank','pixel','reel','story','lyric','book']:
            page.click('[data-id='+key+']')
            page.click('#example')
            page.click('#run')
            expect(page.locator('#feedback')).to_contain_text('template')
            if key=='affiliate':
                page.click('#calculator summary')
                page.fill('#rate','101')
            assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        page.set_viewport_size({'width':1280,'height':860})
        page.goto(address)
        page.click('[data-id=speech]')
        page.select_option('#provider','elevenlabs')
        page.fill('#voice','')
        page.click('[data-id=rank]')
        page.select_option('#provider','groq')
        page.select_option('#provider','ollama')
        page.fill('#model','test:cloud')
        page.fill('#brief','Local only')
        page.click('#run')
        expect(page.locator('#feedback')).to_contain_text('without a cloud tag')
        page.select_option('#provider','groq')
        page.fill('#brief','Draft one')
        page.fill('#cost','0.04')
        page.click('#probe')
        page.select_option('#models','test-model')
        expect(page.locator('#cost')).to_have_value('')
        page.fill('#cost','0.03')
        page.fill('#brief','Draft two')
        expect(page.locator('#cost')).to_have_value('')
        page.fill('#limit','0.05')
        page.click('#budget')
        expect(page.locator('#feedback')).to_contain_text('limit updated')
        page.fill('#cost','0.06')
        page.click('#run')
        expect(page.locator('#feedback')).to_contain_text('Budget exceeded')
        expect(page.locator('#history').get_by_text('Retry')).to_have_count(1)
        page.fill('#cost','0.01')
        page.click('#run')
        expect(page.locator('#result')).to_have_text('Accepted')
        page.click('#run')
        expect(page.locator('#feedback')).to_contain_text('Access denied')
        expect(page.locator('#result')).to_have_text('Accepted')
        with page.expect_response('**/draft'):
            page.fill('#brief','Do not overwrite')
        with page.expect_response('**/read'):
            page.locator('#history .line').filter(has_text='done').get_by_text('View').click()
        expect(page.locator('#brief')).to_have_value('Do not overwrite')
        page.reload()
        expect(page.locator('#brief')).to_have_value('Do not overwrite')
        page.click('#clear')
        expect(page.locator('#result')).to_have_text('Cleared.')
        page.reload()
        expect(page.locator('#tabs button')).to_have_count(8)
        expect(page.locator('#brief')).to_have_value('')
        assert page.evaluate('localStorage.length')==0
        assert not errors,errors
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=8)
