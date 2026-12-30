# Evaluación de proveedores manga

**Manus AI · 27 de diciembre de 2026**

KawaiiManga no incorpora nuevos proveedores de lectura en esta actualización. Se mantienen los adaptadores existentes y se documentan las alternativas que no cumplen todavía los criterios de API verificable, permiso de uso y compatibilidad con las reglas publicadas.

| Servicio | Evidencia oficial revisada | Decisión para KawaiiManga |
|---|---|---|
| MANGA Plus | Sus términos regulan el uso del contenido distribuido por el servicio e imponen límites a la reproducción, duplicación y acceso no autorizado.[1] | No extraer páginas ni automatizar descarga. Se puede ofrecer un enlace al servicio oficial, sin copiar contenido. |
| WEBTOON | Sus términos prohíben el uso no autorizado de robots, spiders, crawlers y medios automatizados para acceder o recopilar contenido.[2] | No integrar scraping de catálogo o lector. |
| Tapas | Sus términos restringen determinados usos automatizados y el uso indebido del servicio; no conceden una autorización general para extraer o archivar episodios.[3] | No integrar scraping ni descargas automáticas. |
| MyAnimeList | Existe una API v2 con configuración de cliente y OAuth. El acuerdo de API establece restricciones de uso e integración.[4] [5] | No integrar hasta confirmar que una app de lectura de terceros y su uso previsto están permitidos o recibir autorización escrita. |
| Kitsu | La documentación describe una API JSON:API, recursos Manga y paginación. Los registros R18 requieren autorización y configuración de contenido adulto.[6] | Candidato potencial solo para metadatos, tras revisar sus condiciones vigentes y límites operativos. No ofrece por sí misma páginas de lectura. No se añadió a esta build. |

El acceso a sitios oficiales se mantiene como alternativa cuando un proveedor requiere cuenta, pago, créditos o un flujo propio. La integración existente no evade autenticación, cookies, CAPTCHA, controles antibot ni paywalls. La disponibilidad de los sitios y el contenido de sus términos puede cambiar; estas decisiones se basan en las páginas oficiales consultadas en esta revisión.

## Referencias

[1]: https://mangaplus.shueisha.co.jp/static/terms/eng "MANGA Plus by Shueisha Terms of Use"
[2]: https://www.webtoons.com/en/terms "WEBTOON Terms of Use"
[3]: https://help.tapas.io/hc/en-us/articles/115005545248-Terms-of-Service "Tapas Terms of Service"
[4]: https://myanimelist.net/apiconfig/references/api/v2 "MyAnimeList API v2 documentation"
[5]: https://myanimelist.net/static/apiagreement.html "MyAnimeList API Agreement"
[6]: https://hummingbird-me.github.io/api-docs/ "Kitsu API documentation"
