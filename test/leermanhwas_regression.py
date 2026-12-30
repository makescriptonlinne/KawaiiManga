import asyncio
import json
from pathlib import Path

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]
SEARCH = (ROOT / "test/fixtures/leermanhwas-search.html").read_text(encoding="utf-8")
DETAIL_READER = (ROOT / "test/fixtures/leermanhwas-detail-reader.html").read_text(encoding="utf-8")
ADAPTER = ROOT / "app/assets/js/leermanhwas.js"


async def run():
    async with async_playwright() as p:
        browser = await p.chromium.launch(
            executable_path="/usr/bin/chromium",
            args=["--no-sandbox", "--disable-dev-shm-usage"],
        )
        page = await browser.new_page()
        await page.set_content("<!doctype html><html><body></body></html>")
        await page.evaluate(
            """({searchHTML, detailReaderHTML}) => {
              const calls = [];
              const requestCount = new Map();
              const empty = '<!doctype html><html><body><form action="/search/" method="GET"></form><div id="pagination"></div></body></html>';
              const broken = '<!doctype html><html><body><h1>Access denied</h1></body></html>';
              window.__calls = calls;
              window.__requestCount = requestCount;
              window.API = {
                SOURCES: [],
                registerSource(source) { this.SOURCES.push(source); },
                models: {
                  manga(value) { return value; },
                  chapter(value) { return value; }
                },
                net: {
                  async getText(url) {
                    calls.push(url);
                    const parsed = new URL(url);
                    if (parsed.pathname === '/search/') {
                      const term = parsed.searchParams.get('s') || '';
                      const key = term + ':' + (parsed.searchParams.get('page') || '0');
                      const n = (requestCount.get(key) || 0) + 1;
                      requestCount.set(key, n);
                      if (term === 'falla' && n === 1) throw new Error('fallo transitorio simulado');
                      if (term === 'rechazo') { const e = new Error('HTTP 403'); e.status = 403; throw e; }
                      if (term === 'rota') return broken;
                      if (term === '¿Lo Has Visto?' && !parsed.searchParams.has('page')) return searchHTML;
                      if (term === 'falla' && n >= 2) return searchHTML;
                      if (parsed.searchParams.get('page') === '2') return empty;
                      return empty;
                    }
                    if (parsed.pathname.endsWith('/capitulo-12/')) return detailReaderHTML;
                    if (parsed.pathname.endsWith('/capitulo-13/')) return '<div class="reading-img"><div class="reading-content"></div></div>';
                    if (parsed.pathname === '/manhwa/titulo-de-prueba/') return detailReaderHTML;
                    return broken;
                  }
                }
              };
            }""",
            {"searchHTML": SEARCH, "detailReaderHTML": DETAIL_READER},
        )
        await page.add_script_tag(path=str(ADAPTER))
        result = await page.evaluate(
            """async () => {
              const provider = API.SOURCES.find((item) => item.id === 'leermanhwas');
              if (!provider) throw new Error('No se registró LeerManhwas');
              const a18 = provider.adult === true;
              const normalized = await provider.search('¿Lo Has Vísto?', 0);
              const normalizedCalls = window.__calls.slice();
              await provider.search('¿Lo Has Visto?', 1);
              const retried = await provider.search('falla', 0);
              const emptyResult = await provider.search('vacio', 0);
              let malformedError = '', httpError = '', hostileError = '', malformedPageError = '';
              try { await provider.search('rota', 0); } catch (e) { malformedError = e.message; }
              const malformedCalls = window.__calls.filter((url) => url.includes('s=rota'));
              const emptyCalls = window.__calls.filter((url) => url.includes('s=vacio'));
              const before403 = window.__calls.filter((url) => url.includes('s=rechazo')).length;
              try { await provider.search('rechazo', 0); } catch (e) { httpError = e.message; }
              const after403 = window.__calls.filter((url) => url.includes('s=rechazo')).length;
              const detail = await provider.detail('titulo-de-prueba');
              const pages = await provider.pages('/manhwa/titulo-de-prueba/capitulo-12/');
              const fallback = await provider.pageFallback('/manhwa/titulo-de-prueba/capitulo-12/', 2);
              const trulyEmptyPages = await provider.pages('/manhwa/titulo-de-prueba/capitulo-13/');
              try { await provider.pages('https://evil.invalid/manhwa/x/capitulo-1/'); } catch (e) { hostileError = e.message; }
              try { await provider.pages('/not-a-chapter/'); } catch (e) { malformedPageError = e.message; }
              return {
                a18,
                normalizedItems: normalized.items.map((x) => ({id:x.id,title:x.title,cover:x.cover})),
                normalizedHasMore: normalized.hasMore,
                normalizedCalls,
                pageCalls: window.__calls.filter((x) => x.includes('page=2')),
                retriedItems: retried.items.length,
                emptyCount: emptyResult.items.length,
                emptyCalls: emptyCalls.length,
                malformedError,
                malformedCalls,
                httpError,
                callsTo403: after403 - before403,
                detailTitle: detail.manga.title,
                chapters: detail.chapters.map((x) => ({id:x.id,num:x.num})),
                pages,
                fallback,
                trulyEmptyPages,
                hostileError,
                malformedPageError
              };
            }"""
        )
        await browser.close()

    assert result["a18"] is True, result
    assert len(result["normalizedItems"]) == 1, result
    assert result["normalizedItems"][0]["id"] == "lo-has-visto", result
    assert result["normalizedHasMore"] is True, result
    assert any("s=%C2%BFLo%20Has%20V%C3%ADsto%3F" in url for url in result["normalizedCalls"]), result
    assert any("s=%C2%BFLo%20Has%20Visto%3F" in url for url in result["normalizedCalls"]), result
    assert result["pageCalls"] and "page=2" in result["pageCalls"][-1], result
    assert result["retriedItems"] == 1, result
    assert result["emptyCount"] == 0, result
    assert result["emptyCalls"] == 1, result
    assert "HTML inesperado" in result["malformedError"], result
    assert len(result["malformedCalls"]) == 2 and "#km-retry-" in result["malformedCalls"][1], result
    assert "HTTP 403" in result["httpError"] and result["callsTo403"] == 1, result
    assert result["detailTitle"] == "Título de prueba", result
    assert [c["id"] for c in result["chapters"]] == [
        "/manhwa/titulo-de-prueba/capitulo-11.5/",
        "/manhwa/titulo-de-prueba/capitulo-12/",
    ], result
    assert [url.rsplit("/", 1)[-1].split("?", 1)[0] for url in result["pages"]] == [
        "001.webp", "002.jpg", "003.png"
    ], result
    assert "003.png" in result["fallback"] and "width=900" not in result["fallback"], result
    assert result["trulyEmptyPages"] == [], result
    assert "no pertenece" in result["hostileError"], result
    assert "ruta del capítulo" in result["malformedPageError"], result
    assert all(url.startswith("https://cdn") and "leermanhwas.com/online/" in url for url in result["pages"]), result
    print(json.dumps(result, ensure_ascii=False, indent=2))
    print("OK: pruebas robustas aisladas de LeerManhwas")


asyncio.run(run())
