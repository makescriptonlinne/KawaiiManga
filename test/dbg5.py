import asyncio, json, base64
from playwright.async_api import async_playwright
INIT = open('init.js').read()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width":412,"height":892}, is_mobile=True, has_touch=True)
        pg = await ctx.new_page()
        await pg.add_init_script(INIT)
        hits = []
        async def route_img(route):
            url = route.request.url
            if any(h in url for h in ["img1mw.xyz","img2mw.xyz","cdn.readdetectiveconan.com","uploads.mangadex.org","s4.anilist.co"]):
                r = await pg.request.get("http://127.0.0.1:8898/proxy?u=" + url)
                d = await r.json()
                hits.append((url[:60], bool(d.get("b64")), d.get("status"), len(d.get("body","")) ))
                raw = base64.b64decode(d["b64"]) if d.get("b64") else d.get("body","").encode()
                await route.fulfill(status=200, body=raw, headers={"Content-Type": d.get("ctype") or "image/jpeg"})
                return
            await route.continue_()
        await pg.route("**/*", route_img)
        await pg.goto("http://127.0.0.1:8898/index.html#/home", wait_until="load")
        await pg.wait_for_timeout(6000)
        info = await pg.evaluate("""() => {
          const im = document.querySelector('.hero-card img');
          return {src: im && im.src, nw: im && im.naturalWidth, complete: im && im.complete, count: document.querySelectorAll('.mcard img').length};
        }""")
        print(json.dumps({"info": info, "hits": hits[:6]}, indent=1))
        await b.close()
asyncio.run(main())
