import asyncio, json
from playwright.async_api import async_playwright
INIT = open('init.js').read()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width":412,"height":892}, is_mobile=True, has_touch=True, ignore_https_errors=True)
        pg = await ctx.new_page()
        await pg.add_init_script(INIT)
        await pg.add_init_script("window.__IMG_PROXY='https://127.0.0.1:8443/img?u=';")
        reqs=[]
        pg.on("requestfailed", lambda r: reqs.append(("FAIL", r.url[:120], r.failure)))
        pg.on("response", lambda r: reqs.append(("RESP", r.status, r.url[:120])) if 'img?u=' in r.url else None)
        await pg.goto("http://127.0.0.1:8898/index.html#/home", wait_until="load")
        await pg.wait_for_timeout(5000)
        info = await pg.evaluate("""async () => {
          const cards = [...document.querySelectorAll('.mcard')].slice(0,2).map(c=>({html:c.querySelector('.cover').innerHTML.slice(0,160)}));
          const u = 'https://uploads.mangadex.org/covers/32d76d19-8a05-4db0-9fc2-e0b0648fe9d0/e90bdc47-c8b9-4df7-b2c0-17641b645ee1.jpg.512.jpg';
          let st=0, err='';
          try { const r = await fetch('https://127.0.0.1:8443/img?u='+encodeURIComponent(u)); st=r.status; } catch(e){ err=String(e); }
          return {proxy: window.__IMG_PROXY, cards, st, err};
        }""")
        print(json.dumps({"info":info, "reqs":reqs[:8]}, indent=1)[:2000])
        await b.close()
asyncio.run(main())
