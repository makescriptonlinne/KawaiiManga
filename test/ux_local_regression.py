import asyncio
import json
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1] / 'app' / 'assets'
PORT = int(os.environ.get('KM_TEST_PORT', '8898'))


class QuietHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, *_args):
        pass


def serve():
    ThreadingHTTPServer(('127.0.0.1', PORT), QuietHandler).serve_forever()


async def main():
    server = threading.Thread(target=serve, daemon=True)
    server.start()
    injection = r'''(() => {
      localStorage.setItem('km_settings', JSON.stringify({source:location.search.includes('recommendations=1')?'mangapill':'mangadex', mode:'paged', adult:false}));
      localStorage.setItem('km_progress', JSON.stringify({'mangadex:resume-fixture': {
        src:'mangadex', mangaId:'resume-fixture', chapterId:'resume-chapter', title:'Fixture de continuidad',
        label:'Capítulo 7', page:3, total:10, at:Date.now(), finished:false
      }, 'manhwaweb:resume-fixture-2': {src:'manhwaweb',mangaId:'resume-fixture-2',chapterId:'resume-chapter-2',title:'Segunda lectura',label:'Capítulo 2',page:2,total:8,at:Date.now()-1000,finished:false}, 'hitomi:adult-fixture': {src:'hitomi',mangaId:'adult-fixture',chapterId:'adult-chapter',title:'Título adulto oculto',label:'Capítulo',page:1,total:5,at:Date.now()+5000,finished:false}}));
      const original = Object.getOwnPropertyDescriptor(window, 'API');
      let api;
      Object.defineProperty(window, 'API', { configurable:true, get(){return api;}, set(value){
        api=value;
        value.byId('mangadex').home=async()=>({hero:[],rows:[]});
        value.byId('mangadex').browse=async()=>({items:[{src:'mangadex',id:'catalog-fixture',title:'Historia de prueba',cover:'',type:'Manhwa'}],hasMore:false});
        value.byId('mangadex').ping=async()=>{window.__healthPingCount=(window.__healthPingCount||0)+1;return true;};
        const provider=value.byId('mangapill');
        provider.home=async()=>({hero:[{src:'mangapill',id:'recommendation-candidate',title:'Recomendación local',cover:'',genres:['Action']}],rows:[]});
        provider.detail=async(id)=>({manga:{id,title:'Fixture local',cover:'',type:'manga',status:'ongoing',genres:['Action']},chapters:[{id:'ux-chapter',mangaId:id,num:'1',label:'Capítulo local'}]});
        provider.pages=async()=>[
          'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22100%22 height=%22160%22%3E%3Crect width=%22100%22 height=%22160%22 fill=%22%23ff6ba8%22/%3E%3C/svg%3E',
          'data:image/png;base64,INVALID_LOCAL_FIXTURE'
        ];
      }});
    })();'''
    results = {}
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox','--disable-dev-shm-usage'])
        page = await browser.new_page(viewport={'width':412,'height':892}, is_mobile=True, has_touch=True)
        page.on('request', lambda request: results.setdefault('externalRequests', []).append(request.url) if not request.url.startswith(f'http://127.0.0.1:{PORT}/') and not request.url.startswith('data:') else None)
        page.on('pageerror', lambda error: results.setdefault('pageErrors', []).append(str(error)))
        await page.add_init_script(injection)
        await page.goto(f'http://127.0.0.1:{PORT}/index.html#/home', wait_until='load')
        await page.wait_for_selector('.continue-card', timeout=10000)
        results['continueCardCount'] = await page.locator('.continue-card').count()
        results['continueCard'] = await page.locator('.continue-card').first.inner_text()
        results['continueLink'] = await page.locator('.continue-action').first.get_attribute('href')
        results['adultProgressHidden'] = await page.get_by_text('Título adulto oculto').count() == 0
        await page.goto(f'http://127.0.0.1:{PORT}/index.html#/settings', wait_until='load')
        await page.wait_for_selector('#simpleUiSw')
        await page.locator('#checkProviderHealth').click()
        await page.wait_for_function("document.querySelector('#providerHealthStatus')?.textContent.includes('Respuesta recibida')")
        results['providerHealth'] = await page.locator('#providerHealthStatus').inner_text()
        results['healthPingCount'] = await page.evaluate('window.__healthPingCount')
        await page.locator('#simpleUiSw').click()
        await page.locator('#reduceMotionSw').click()
        results['simpleUiStored'] = await page.evaluate("JSON.parse(localStorage.getItem('km_settings')).simpleUi")
        results['reduceMotionStored'] = await page.evaluate("JSON.parse(localStorage.getItem('km_settings')).reduceMotion")
        results['accessibilityClasses'] = await page.evaluate("({simple:document.body.classList.contains('simple-ui'), reduced:document.body.classList.contains('reduce-motion')})")
        await page.goto(f'http://127.0.0.1:{PORT}/index.html#/catalog?src=mangadex', wait_until='load')
        await page.wait_for_selector('.catalog-masthead')
        await page.wait_for_selector('#catGrid .mcard')
        results['catalogHeading'] = await page.locator('#catTitle').inner_text()
        results['catalogStatus'] = await page.locator('#catStatus').inner_text()
        await page.locator('[data-cat-layout="wide"]').click()
        results['catalogWideLayout'] = await page.locator('#catGrid').evaluate("el => el.classList.contains('density-wide')")
        results['catalogLayoutStored'] = await page.evaluate("JSON.parse(localStorage.getItem('km_settings')).catalogLayout")
        await page.goto(f'http://127.0.0.1:{PORT}/index.html#/read/mangapill/ux-fixture/ux-chapter', wait_until='load')
        await page.wait_for_selector('.r-page', timeout=10000)
        await page.wait_for_function("document.querySelector('.r-page')?.naturalWidth > 0", timeout=10000)
        await page.locator('#rind').click()
        await page.wait_for_selector('#jumpPage')
        await page.locator('#jumpPage').fill('2')
        await page.locator('#jumpPageGo').click()
        await page.wait_for_function("document.querySelector('#rind')?.textContent.trim() === '2 / 2'", timeout=5000)
        results['jumpPageStatus'] = await page.locator('#rind').inner_text()
        results['jumpAccessible'] = await page.locator('#rind').get_attribute('aria-label')
        await page.wait_for_selector('.r-page-error [data-skip-page]', timeout=10000)
        await page.locator('.r-page-error [data-skip-page]').click()
        results['failedPageSkip'] = await page.locator('.r-page-error').inner_text()
        await page.goto(f'http://127.0.0.1:{PORT}/index.html#/manga/mangapill/recent-fixture', wait_until='load')
        await page.wait_for_selector('.detail-meta h1', timeout=10000)
        await page.goto(f'http://127.0.0.1:{PORT}/index.html?recommendations=1#/home', wait_until='load')
        await page.wait_for_selector('.hero-card', timeout=10000)
        results['recommendationLinks'] = await page.evaluate("(() => { const h=[...document.querySelectorAll('.sec-head h2')].find(x=>x.textContent.includes('En sintonía con tus lecturas')); if(!h)return []; const row=h.closest('.sec-head').nextElementSibling; return [...row.querySelectorAll('.mcard')].map(x=>x.getAttribute('href')); })()")
        await browser.close()
    if results.get('externalRequests'):
        raise AssertionError(f"Test made unexpected external requests: {results['externalRequests']}")
    if results.get('pageErrors'):
        raise AssertionError(f"Browser exceptions: {results['pageErrors']}")
    assert results['continueLink'] == '#/read/mangadex/resume-fixture/resume-chapter'
    assert results['continueCardCount'] == 2
    assert results['adultProgressHidden'] is True
    assert results['healthPingCount'] == 1 and 'Respuesta recibida' in results['providerHealth']
    assert results['simpleUiStored'] is True and results['reduceMotionStored'] is True
    assert results['accessibilityClasses'] == {'simple': True, 'reduced': True}
    assert results['catalogHeading'] == 'Catálogo'
    assert results['catalogWideLayout'] is True and results['catalogLayoutStored'] == 'wide'
    assert 'Historia de prueba' not in results['catalogStatus'] and '1 títulos' in results['catalogStatus']
    assert results['jumpPageStatus'] == '2 / 2'
    assert 'omitida' in results['failedPageSkip']
    assert results['recommendationLinks'] == ['#/manga/mangapill/recommendation-candidate']
    print(json.dumps(results, ensure_ascii=False, indent=2))


asyncio.run(main())
