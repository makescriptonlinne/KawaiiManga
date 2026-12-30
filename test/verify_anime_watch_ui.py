#!/usr/bin/env python3
"""Prueba UI del flujo Anime en Chromium usando AnimeHTTP simulado; no ejecuta Android/Media3."""
import asyncio
import json
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1] / "app" / "assets"
PORT = 8899
SCREENSHOT = Path("/home/ubuntu/work/deliverables/KawaiiManga-anime-ui-test.png")
SCREENSHOT_BROWSER_ONLY = Path("/home/ubuntu/work/deliverables/KawaiiManga-anime-browser-only-test.png")
SCREENSHOT_MANUAL_ONLY = Path("/home/ubuntu/work/deliverables/KawaiiManga-anime-manual-only-test.png")
SCREENSHOT_EMPTY_CATALOG = Path("/home/ubuntu/work/deliverables/KawaiiManga-anime-empty-catalog-test.png")


class QuietHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, fmt, *args):
        pass


async def main():
    server = ThreadingHTTPServer(("127.0.0.1", PORT), QuietHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    errors = []
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(
                executable_path="/usr/bin/chromium",
                args=["--no-sandbox", "--disable-dev-shm-usage"],
            )
            page = await browser.new_page(viewport={"width": 412, "height": 915}, device_scale_factor=1)
            page.on("pageerror", lambda error: errors.append(str(error)))
            await page.add_init_script("""
              window.__playerOpened = null;
              window.__browserPageOpened = null;
              window.__providerCalls = [];
              window.AnimeHTTP = {
                call: function(requestId, providerId, action, argsJson) {
                  window.__providerCalls.push([providerId, action]);
                  const args = JSON.parse(argsJson || '{}');
                  let data = [];
                  if (action === 'servers' && providerId === 'animejd') data = [
                    {server: 'Embed verificado', url: 'https://animejd.example.test/embed/episode-1', browserOnly: true}
                  ];
                  else if (action === 'servers') data = [
                    {server: 'Servidor primario', url: 'https://media.example.test/embed/episode-1'},
                    {server: 'Servidor alternativo', url: 'https://media.example.test/embed/episode-1b'}
                  ];
                  else if (action === 'info') data = {
                    title: 'Fullmetal Alchemist', synopsis: '', poster: '', genres: [],
                    episodes: [{episode:'1',date:''},{episode:'2',date:''}]
                  };
                  setTimeout(function() {
                    window.__animeNativeResolve(requestId, JSON.stringify({ok:true,data:data}));
                  }, 20);
                },
                openPlayer: function() { window.__playerOpened = Array.from(arguments); },
                openBrowserPage: function() { window.__browserPageOpened = Array.from(arguments); },
                setWebProtectionEnabled: function() {},
                clearResolvedCache: function() {}
              };
            """)
            await page.goto(f"http://127.0.0.1:{PORT}/index.html#/anime/watch/tioanime/fullmetal-alchemist/1?provider=tioanime", wait_until="load")
            await page.wait_for_function("window.__playerOpened !== null", timeout=6000)
            await page.wait_for_timeout(1800)
            opened = await page.evaluate("window.__playerOpened")
            assert opened and opened[0] == "https://media.example.test/embed/episode-1", opened
            assert opened[1] == "Fullmetal Alchemist · Episodio 1", opened
            assert opened[3] == "tioanime", opened
            assert opened[4] == "fullmetal-alchemist", opened
            assert opened[5] == "1", opened
            assert "URL de vídeo compatible" in await page.locator("#view").inner_text()
            assert not errors, errors
            SCREENSHOT.parent.mkdir(parents=True, exist_ok=True)
            await page.screenshot(path=str(SCREENSHOT), full_page=True)

            await page.evaluate("window.__playerOpened = null; window.__browserPageOpened = null; window.location.hash = '#/anime/watch/animejd/sample-series/1?provider=animejd'")
            await page.wait_for_function("window.__browserPageOpened !== null", timeout=6000)
            browser_page = await page.evaluate("window.__browserPageOpened")
            assert browser_page and browser_page[0] == "https://animejd.example.test/embed/episode-1", browser_page
            assert browser_page[2] == "animejd", browser_page
            assert await page.locator("#view").get_by_text("no entregó una URL de vídeo directo", exact=False).count() > 0
            assert await page.evaluate("window.__playerOpened") is None
            assert not errors, errors
            await page.wait_for_timeout(700)
            await page.screenshot(path=str(SCREENSHOT_BROWSER_ONLY), full_page=True)

            before_manual_calls = await page.evaluate("window.__providerCalls.length")
            await page.evaluate("window.__browserPageOpened = null; window.location.hash = '#/anime?provider=animegratis'")
            await page.locator("#openManualProvider").click()
            manual_page = await page.evaluate("window.__browserPageOpened")
            assert manual_page and manual_page[0].rstrip("/") == "https://animegratis.net", manual_page
            assert manual_page[2] == "animegratis", manual_page
            assert await page.evaluate("window.__providerCalls.length") == before_manual_calls
            assert "modo manual" in await page.locator("#view").inner_text()
            await page.screenshot(path=str(SCREENSHOT_MANUAL_ONLY), full_page=True)

            await page.evaluate("window.__browserPageOpened = null; window.location.hash = '#/anime?provider=anizone'")
            empty_catalog_button = page.locator('[data-open-anime-source="anizone"]')
            await empty_catalog_button.wait_for(timeout=6000)
            assert "no devolvió títulos" in await page.locator("#view").inner_text()
            await empty_catalog_button.click()
            empty_catalog_page = await page.evaluate("window.__browserPageOpened")
            assert empty_catalog_page and empty_catalog_page[0] == "https://anizone.to", empty_catalog_page
            assert empty_catalog_page[2] == "anizone", empty_catalog_page
            await page.screenshot(path=str(SCREENSHOT_EMPTY_CATALOG), full_page=True)

            print(json.dumps({
                "status": "passed",
                "browser": "Chromium headless",
                "provider": opened[3],
                "episode": opened[5],
                "autoplay_bridge_call": True,
                "selected_url": opened[0],
                "browser_only_provider": browser_page[2],
                "browser_only_autoplay_bridge_call": True,
                "manual_only_provider": manual_page[2],
                "manual_only_skipped_catalog_bridge": True,
                "empty_catalog_provider": empty_catalog_page[2],
                "empty_catalog_official_webview_fallback": True,
                "page_errors": errors,
                "screenshot": str(SCREENSHOT),
                "browser_only_screenshot": str(SCREENSHOT_BROWSER_ONLY),
                "manual_only_screenshot": str(SCREENSHOT_MANUAL_ONLY),
                "empty_catalog_screenshot": str(SCREENSHOT_EMPTY_CATALOG),
                "scope": "UI/JavaScript only; no Android runtime, ExoPlayer or live host playback"
            }, ensure_ascii=False, indent=2))
            await browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    asyncio.run(main())
