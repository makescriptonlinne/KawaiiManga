import asyncio, json
from playwright.async_api import async_playwright
INIT = open('init.js').read()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        pg = await (await b.new_context()).new_page()
        await pg.add_init_script(INIT)
        await pg.goto("http://127.0.0.1:8898/index.html#/home", wait_until="load")
        await pg.wait_for_timeout(800)
        r = await pg.evaluate("""async () => {
          const orig = window.NativeHTTP.request;
          let last = null, resp = null;
          window.NativeHTTP.request = function(id, m, u, h, bd){ last = u; return orig(id, m, u, h, bd); };
          const origRes = window.__netResolve;
          window.__netResolve = function(id, payload){ resp = payload; return origRes(id, payload); };
          try { await API.byId('mangadex').browse({type:'manhwa'}); } catch(e) { return {url:last, err:String(e), resp:String(resp).slice(0,300)}; }
          return {url:last, ok:true};
        }""")
        print(json.dumps(r, indent=1)[:1200])
        await b.close()
asyncio.run(main())
