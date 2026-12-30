import asyncio
import json
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = 'http://127.0.0.1:8898'
IMAGE_PROXY = 'https://127.0.0.1:8443/img?u='
INIT = (ROOT / 'test/init.js').read_text(encoding='utf-8')
OUT = ROOT / 'test/reader-regression-results.json'
SHOTS = ROOT / 'test/shots'
MANGADEX_FIXTURE = 'dc07afaa-643a-4bf4-a9d0-b21ecc101736'
MANGAPILL_FIXTURE = '8136/solo-leveling-novel'


async def main():
    SHOTS.mkdir(parents=True, exist_ok=True)
    result = {'checks': {}, 'errors': []}
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
        context = await browser.new_context(viewport={'width': 412, 'height': 892}, device_scale_factor=2, is_mobile=True, has_touch=True, ignore_https_errors=True)
        page = await context.new_page()
        page.on('pageerror', lambda exc: result['errors'].append(str(exc)))
        await page.add_init_script(INIT)
        await page.add_init_script("window.__IMG_PROXY='https://127.0.0.1:8443/img?u=';")

        # MangaDex: select English, verify filtering and persistence across reload.
        await page.goto(BASE + '/index.html#/manga/mangadex/' + MANGADEX_FIXTURE, wait_until='load')
        await page.wait_for_selector('#mdChapterLang', timeout=45000)
        initial = await page.locator('#mdChapterLang').input_value()
        await page.select_option('#mdChapterLang', 'en')
        await page.wait_for_function("localStorage.getItem('km_settings') && JSON.parse(localStorage.getItem('km_settings')).mangadexChapterLang === 'en'", timeout=45000)
        await page.wait_for_function("document.querySelector('#mdChapterLang') && document.querySelector('#mdChapterLang').value === 'en'", timeout=45000)
        lang_rows = await page.locator('#chList .ch-item').count()
        lang_codes = await page.locator('#chList .ch-item .ch-info span').all_text_contents()
        result['checks']['mangadex_language'] = {
            'initial': initial,
            'selected': await page.locator('#mdChapterLang').input_value(),
            'chapter_rows_rendered': lang_rows,
            'visible_language_labels': lang_codes,
            'all_visible_rows_match_english': all('EN' in label.upper() for label in lang_codes) if lang_rows else None,
        }
        await page.screenshot(path=str(SHOTS / '31_mangadex_language_en.png'))
        await page.reload(wait_until='load')
        await page.wait_for_selector('#mdChapterLang', timeout=45000)
        result['checks']['mangadex_language_persisted_after_reload'] = await page.locator('#mdChapterLang').input_value() == 'en'

        # Accessibility/profile controls: persist reader brightness and page width.
        await page.goto(BASE + '/index.html#/settings', wait_until='load')
        await page.wait_for_selector('#readerBrightness', timeout=30000)
        await page.locator('#readerBrightness').evaluate("el => { el.value = '115'; el.dispatchEvent(new Event('input', {bubbles:true})); }")
        await page.locator('#readerPageWidth').evaluate("el => { el.value = '90'; el.dispatchEvent(new Event('input', {bubbles:true})); }")
        await page.wait_for_function("JSON.parse(localStorage.getItem('km_settings')).readerBrightness === 115 && JSON.parse(localStorage.getItem('km_settings')).readerPageWidth === 90")
        await page.reload(wait_until='load')
        await page.wait_for_selector('#readerBrightness', timeout=30000)
        result['checks']['reader_profile_persisted'] = await page.locator('#readerBrightness').input_value() == '115' and await page.locator('#readerPageWidth').input_value() == '90'

        # MangaPill: hold one real image request failed to expose a single-page error,
        # then allow the same URL and verify the manual retry recovers it.
        await page.evaluate('''() => { window.__readerFixtureReady = false; }''')
        sample_promise = page.evaluate('''async (id) => {
          const p = API.byId('mangapill');
          const d = await p.detail(id);
          const ch = (d.chapters||[]).find(x => x.id) || null;
          if (!ch) return {error:'no chapter'};
          const urls = await p.pages(ch.id, id, {}, ch);
          return {chapterId:ch.id, chapterLabel:ch.label, pages:urls.length, target:urls[0]||''};
        }''', MANGAPILL_FIXTURE)
        sample = await asyncio.wait_for(sample_promise, timeout=90)
        result['checks']['mangapill_fixture'] = sample
        if sample.get('target'):
            state = {'blocked': True, 'matched': 0}
            async def control_image(route):
                q = parse_qs(urlparse(route.request.url).query)
                original = q.get('u', [''])[0]
                if original == sample['target'] and state['blocked']:
                    state['matched'] += 1
                    await route.abort('failed')
                else:
                    await route.continue_()
            await page.route('https://127.0.0.1:8443/img?u=*', control_image)
            route = '#/read/mangapill/' + quote_path(MANGAPILL_FIXTURE) + '/' + quote_path(sample['chapterId'])
            await page.goto(BASE + '/index.html' + route, wait_until='load')
            await page.wait_for_selector('.r-page', timeout=60000)
            try:
                await page.wait_for_selector('.r-page-error button', timeout=20000)
                result['checks']['individual_page_error_button_shown'] = True
            except Exception:
                result['checks']['individual_page_error_button_shown'] = False
            result['checks']['failed_url_interceptions'] = state['matched']
            await page.screenshot(path=str(SHOTS / '32_reader_single_page_failed.png'))
            state['blocked'] = False
            retry_button = page.locator('.r-page-error button').first
            if await retry_button.count():
                await retry_button.click()
                try:
                    await page.wait_for_function("(() => { const img = document.querySelector('.r-page[alt^=\"Página 1 de\"]'); return !!img && img.naturalWidth > 0; })()", timeout=30000)
                    result['checks']['manual_single_page_retry_loaded'] = True
                except Exception:
                    result['checks']['manual_single_page_retry_loaded'] = False
            else:
                result['checks']['manual_single_page_retry_loaded'] = False
            await page.wait_for_timeout(500)
            await page.screenshot(path=str(SHOTS / '33_reader_single_page_retried.png'))
            await page.unroute('https://127.0.0.1:8443/img?u=*', control_image)
        else:
            result['checks']['individual_page_error_button_shown'] = False
            result['checks']['manual_single_page_retry_loaded'] = False

        await browser.close()
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(result, ensure_ascii=False, indent=2))
    print('Saved:', OUT)


def quote_path(value):
    from urllib.parse import quote
    return quote(str(value), safe='')


asyncio.run(main())
