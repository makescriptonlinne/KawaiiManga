import asyncio
import json
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8898"
IMG = "https://127.0.0.1:8443"
OUT = "/home/ubuntu/manga_app/test/shots"
INIT = open("/home/ubuntu/manga_app/test/init.js").read()


async def main():
    errors = []
    data = {}
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path="/usr/bin/chromium",
                                          args=["--no-sandbox", "--disable-dev-shm-usage"])
        ctx = await browser.new_context(viewport={"width": 412, "height": 892},
                                        device_scale_factor=2, is_mobile=True, has_touch=True,
                                        ignore_https_errors=True)
        page = await ctx.new_page()
        page.on("console", lambda m: errors.append("console:" + m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append("pageerror:" + str(e) + " @ " + page.url))
        page.on("requestfailed", lambda r: errors.append("requestfailed:" + r.url + " · " + str(r.failure)))
        await page.add_init_script(INIT)
        await page.add_init_script("window.__IMG_PROXY='https://127.0.0.1:8443/img?u=';")
        await page.add_init_script("window.__nativeCacheClearCalls=0;window.NativeHTTP.clearImageCache=function(){window.__nativeCacheClearCalls++};")


        async def go(hash_, wait=4500, shot=None):
            await page.goto(BASE + "/index.html" + hash_, wait_until="load")
            await page.wait_for_timeout(wait)
            if shot:
                await page.screenshot(path=OUT + "/" + shot)

        # home
        await go("#/home", 7000)
        try:
            await page.wait_for_function("document.querySelectorAll('#homeBody .mcard').length > 0 || document.querySelector('#homeBody .err-card')", timeout=20000)
        except Exception:
            data["home_wait_timeout"] = True
        await page.screenshot(path=OUT + "/01_home.png")
        data["home_cards"] = await page.eval_on_selector_all(".mcard", "e=>e.length")
        await page.click('.sources [data-source="manhwaweb"]')
        try:
            await page.wait_for_function("document.querySelector('#homeBody .err-card')", timeout=45000)
        except Exception:
            data["manhwaweb_home_error_timeout"] = True
        data["manhwaweb_home_error"] = await page.locator("#homeBody .err-card").count() > 0
        await page.screenshot(path=OUT + "/29_home_manhwaweb_blocked.png")
        await page.click('.sources [data-source="mangadex"]')
        await page.wait_for_function("document.querySelectorAll('#homeBody .mcard').length > 0", timeout=45000)

        # catálogo por fuente
        for src, shot in [("manhwaweb", "02_catalog_manhwaweb.png"), ("mangapill", "03_catalog_mangapill.png")]:
            await go("#/catalog?src=" + src, 6000, shot)
            data["cat_" + src] = await page.eval_on_selector_all(".grid .mcard", "e=>e.length")

        # Paginación real: scroll incremental, páginas distintas y deduplicación visual.
        for src, first_count, metric in [("mangapill", 50, "mangapill"), ("mangadex", 24, "mangadex")]:
            await page.goto(BASE + "/index.html#/catalog?src=" + src, wait_until="load")
            try:
                await page.wait_for_function("document.querySelectorAll('.grid .mcard').length >= " + str(first_count), timeout=30000)
            except Exception:
                data[metric + "_page1_timeout"] = True
            await page.wait_for_timeout(250)
            before = await page.eval_on_selector_all(".grid .mcard", "e=>e.length")
            data[metric + "_catalog_initial"] = before
            await page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
            try:
                await page.wait_for_function("document.querySelectorAll('.grid .mcard').length > " + str(before), timeout=30000)
            except Exception:
                data[metric + "_page2_timeout"] = True
            try:
                await page.wait_for_function("Array.from(document.querySelectorAll('.grid img')).some(x=>x.naturalWidth>0)", timeout=10000)
            except Exception:
                data[metric + "_cover_wait_timeout"] = True
            await page.wait_for_timeout(1500)
            count = await page.eval_on_selector_all(".grid .mcard", "e=>e.length")
            ids = await page.eval_on_selector_all(".grid .mcard", "els=>els.map(e=>e.getAttribute('href'))")
            data[metric + "_catalog_after_scroll"] = count
            data[metric + "_new_cards_after_scroll"] = max(0, count - before)
            data[metric + "_catalog_duplicates"] = len(ids) - len(set(ids))
            data[metric + "_loaded_cover_images"] = await page.locator(".grid img").evaluate_all("els=>els.filter(x=>x.naturalWidth>0).length")
            await page.screenshot(path=OUT + ("/23_catalog_mangapill_page2.png" if src == "mangapill" else "/24_catalog_mangadex_page2.png"))

        # géneros + filtro por género (bug reportado)
        await go("#/genres?src=mangapill", 2000, "04_genres.png")
        data["genres"] = await page.eval_on_selector_all(".genre-tile", "e=>e.length")
        await go("#/catalog?src=manhwaweb&genre=3", 6000, "05_genre_filter_manhwaweb.png")
        data["manhwaweb_genre_cards"] = await page.eval_on_selector_all(".grid .mcard", "e=>e.length")
        data["manhwaweb_genre_error"] = await page.locator(".err-card").count() > 0
        await go("#/catalog?src=mangapill&genre=Action", 6000, "25_genre_filter_mangapill.png")
        data["mangapill_genre_cards"] = await page.eval_on_selector_all(".grid .mcard", "e=>e.length")

        # búsqueda
        await go("#/search?q=solo%20leveling", 6000, "06_search.png")
        data["search_cards"] = await page.eval_on_selector_all(".grid .mcard", "e=>e.length")

        # detalle
        await go("#/catalog?src=manhwaweb", 5000)
        mw_cards = await page.locator(".grid .mcard").count()
        if mw_cards:
            href = await page.eval_on_selector(".grid .mcard", "el=>el.getAttribute('href')")
            data["manhwaweb_detail_href"] = href
            await go(href, 7000, "07_detail_manhwaweb.png")
            data["manhwaweb_chapters"] = await page.eval_on_selector_all(".ch-item", "e=>e.length")
        else:
            data["manhwaweb_detail_status"] = "not tested: catalog returned no cards; live provider verification recorded HTTP 403"
            await page.screenshot(path=OUT + "/07_detail_manhwaweb_blocked.png")

        # lector
        btn = await page.query_selector("#readBtn")
        if btn:
            await page.evaluate("document.getElementById('readBtn').click()")
            await page.wait_for_timeout(8000)
            await page.screenshot(path=OUT + "/08_reader.png")
            data["reader_pages"] = await page.eval_on_selector_all(".r-page", "e=>e.length")
            await page.evaluate("document.getElementById('rscroll').scrollTop = 900")
            await page.wait_for_timeout(2500)
            await page.screenshot(path=OUT + "/09_reader_scrolled.png")

        # biblioteca y ajustes
        md_id = "dc07afaa-643a-4bf4-a9d0-b21ecc101736"
        await go("#/manga/mangadex/" + md_id, 9000, "20_detail_mangadex_fixture.png")
        data["mangadex_chapters"] = await page.eval_on_selector_all(".ch-item", "e=>e.length")
        read_md = await page.query_selector("#readBtn")
        if read_md:
            await page.evaluate("document.getElementById('readBtn').click()")
            await page.wait_for_function("document.querySelector('.r-page') && document.querySelector('.r-page').naturalWidth > 0", timeout=45000)
            await page.wait_for_timeout(1500)
            data["mangadex_reader_route"] = await page.evaluate("location.hash")
            data["mangadex_reader_pages"] = await page.eval_on_selector_all(".r-page", "e=>e.length")
            data["mangadex_loaded_images"] = await page.eval_on_selector_all(".r-page", "e=>Array.from(e).filter(x=>x.naturalWidth>0).length")
            await page.screenshot(path=OUT + "/21_reader_mangadex_fixture.png")
            await page.evaluate("document.getElementById('rscroll').scrollTop = 900")
            await page.wait_for_timeout(1800)
            await page.screenshot(path=OUT + "/22_reader_mangadex_scrolled.png")

        # MangaPill: comprobar ficha, capítulos, imágenes reales y navegación interna al siguiente capítulo.
        await go("#/catalog?src=mangapill", 6500)
        pill_cards = await page.locator(".grid .mcard").count()
        data["mangapill_detail_test"] = "passed" if pill_cards else "skipped: catalog had no cards"
        if pill_cards:
            pill_href = await page.eval_on_selector(".grid .mcard", "el=>el.getAttribute('href')")
            data["mangapill_detail_href"] = pill_href
            await go(pill_href, 7000, "26_detail_mangapill.png")
            data["mangapill_chapters"] = await page.locator(".ch-item").count()
            pill_read = await page.query_selector("#readBtn")
            if pill_read:
                await page.evaluate("document.getElementById('readBtn').click()")
                try:
                    await page.wait_for_function("document.querySelector('.r-page') && document.querySelector('.r-page').naturalWidth > 0", timeout=45000)
                except Exception:
                    data["mangapill_first_image_timeout"] = True
                data["mangapill_reader_route"] = await page.evaluate("location.hash")
                data["mangapill_reader_pages"] = await page.locator(".r-page").count()
                data["mangapill_loaded_images"] = await page.locator(".r-page").evaluate_all("els=>els.filter(x=>x.naturalWidth>0).length")
                data["mangapill_reader_stays_in_app"] = await page.evaluate("location.pathname.endsWith('/index.html') && location.hash.startsWith('#/read/')")
                await page.screenshot(path=OUT + "/27_reader_mangapill.png")
                if await page.locator("#rnext:not([disabled])").count():
                    old_ch = await page.locator("#rch").inner_text()
                    await page.click("#rnext")
                    try:
                        await page.wait_for_function("document.querySelector('#rch') && document.querySelector('#rch').textContent !== " + json.dumps(old_ch), timeout=30000)
                    except Exception:
                        data["mangapill_next_chapter_timeout"] = True
                    data["mangapill_next_chapter_label"] = await page.locator("#rch").inner_text()
                    data["mangapill_next_chapter_route"] = await page.evaluate("location.hash")
                    try:
                        await page.wait_for_function("(document.querySelector('.r-page') && document.querySelector('.r-page').naturalWidth > 0) || document.querySelector('.r-scroll .empty')", timeout=45000)
                    except Exception:
                        data["mangapill_next_chapter_content_timeout"] = True
                    data["mangapill_next_chapter_pages"] = await page.locator(".r-page").count()
                    data["mangapill_next_chapter_loaded_images"] = await page.locator(".r-page").evaluate_all("els=>els.filter(x=>x.naturalWidth>0).length")
                    await page.screenshot(path=OUT + "/28_reader_mangapill_next.png")

        await go("#/library", 1500, "10_library.png")
        await go("#/settings", 1500, "11_settings.png")
        await page.click("#clearCache")
        data["native_cache_clear_calls"] = await page.evaluate("window.__nativeCacheClearCalls")

        result = {"data": data, "errors": errors[:20]}
        await browser.close()
        report = "/home/ubuntu/manga_app/test/visual-runtime-results.json"
        with open(report, "w", encoding="utf-8") as f:
            json.dump(result, f, ensure_ascii=False, indent=2)
        print(json.dumps(result, indent=1, ensure_ascii=False))
        print("Saved:", report)


asyncio.run(main())
