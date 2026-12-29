# Verificación de descubrimiento por agentes (#105)

28 de diciembre de 2026, 23:15 (UTC−05:00). La referencia en producción era el despliegue de `master` en `5a8a8d2`. [Ejecución de GitHub Pages](https://github.com/Saackboi/portfolio/actions/runs/52446652681)

| Comprobación | Producción durante la verificación | Compilación de `seo/105-agent-discovery` servida localmente |
| --- | --- | --- |
| `GET /llms.txt` | `404`, `text/html; charset=utf-8` | `200 OK` directo, `text/plain`, 737 bytes UTF-8. El cuerpo coincide con el archivo generado y contiene Markdown sin HTML. |
| Portada y fichas sin JavaScript | Siete respuestas `200` con contenido prerenderizado. | Siete respuestas `200`. La portada contiene las secciones de inicio, perfil, proyectos y contacto. Cada ficha contiene un título visible y un canonical HTTPS que coincide con `og:url`. |
| JSON-LD inicial | `ProfilePage` con `Person`, nombre, alias, GitHub, LinkedIn y afiliación a ORIZON. | Mismos datos y una descripción que coincide con la biografía visible y con el resumen de `llms.txt`. |
| Sitemap y catálogo | Siete URLs canónicas, incluida la portada. Los seis enlaces de la galería coinciden con las fichas. | Coincidencia exacta de las seis fichas entre `llms.txt`, la galería, el manifiesto prerenderizado y el sitemap. |
| Acceso a recursos | 53 recursos del mismo origen con HTTP `200` y tipos distintos de HTML. | 53 recursos con el mismo resultado. Se verificaron los recursos referenciados en el HTML inicial (`src`, `srcset`, hojas de estilo, precargas e imágenes Open Graph), además de `robots.txt`, sitemap, favicon y CV PDF. |

Los seis slugs comprobados fueron `cel-utp`, `jornada-industrial`, `orizon-page`, `self-hosting-server`, `treecify` y `vertex-management-system`. Los nueve enlaces de `llms.txt` estaban accesibles de forma anónima y directa en sus URLs publicadas. Además de las seis fichas se incluyeron el portafolio, GitHub y ORIZON. LinkedIn sigue en el perfil y devolvió HTTP `999` a las solicitudes anónimas de esta comprobación, por lo que se omitió de `llms.txt`.

El generador toma los títulos y las URLs canónicas de las fichas producidas por el catálogo público y la identidad del JSON-LD prerenderizado. `npm run build` regenera el archivo en el mismo directorio que el sitemap en cada publicación. El resultado coincide con los seis proyectos públicos esperados y se limita a los títulos y URLs de las fichas y los datos de perfil descritos. La prueba de `PortfolioContentService` verifica el descarte de documentos con `draft: true`, `private: true` o `published: false` y la eliminación de campos no públicos. Queda pendiente verificar las reglas de Firestore desplegadas y el marcado de visibilidad de los documentos en el CMS.

## Reproducción

Con la configuración de compilación del proyecto disponible, ejecutar en PowerShell. La compilación estricta terminó correctamente con seis advertencias de presupuesto CSS y las 29 pruebas pasaron.

```powershell
npm ci
$env:REQUIRE_PRERENDER_CONTENT = 'true'
npm run build -- --configuration production
npm test -- --watch=false
python -m http.server 8105 --bind 127.0.0.1 --directory dist/Portfolio/browser
```

Desde otra terminal:

```powershell
curl.exe -si http://127.0.0.1:8105/llms.txt
curl.exe -fsS http://127.0.0.1:8105/sitemap.xml
curl.exe -fsS http://127.0.0.1:8105/robots.txt
Get-Content dist/Portfolio/prerendered-routes.json
```

Para repetir la inspección sin JavaScript, obtener la portada y las URLs del sitemap por HTTP y analizar cada cuerpo con `new JSDOM(html)`, con la ejecución de scripts deshabilitada de forma predeterminada. Comparar los enlaces de `app-project-gallery` y de `llms.txt` con los `<loc>` y con `link[rel="canonical"]` de cada ficha. Comprobar `article.project-detail h1`, `meta[property="og:url"]` y el `script[type="application/ld+json"]` de la portada. Resolver los recursos respecto a `<base href>` y solicitar las rutas del mismo origen para comprobar su disponibilidad. Repetir con `https://kojidev.me` como origen.

## Ora y seguimiento

- Ora devolvió HTTP `200` y mostró el informe histórico de **14/100 del 23/12/2026**. Su control **Rescan** apunta a `/scan/kojidev.me?rescan=1`. GitHub Pages despliega desde `master`, y la rama de #105 todavía no estaba publicada. La puntuación histórica se registra como referencia. [Informe de Ora](https://ora.ai/score/kojidev.me)
- Tras el despliegue, comprobar primero el HTTP `200`, el tipo de texto y el contenido de `https://kojidev.me/llms.txt`. Ejecutar entonces **Rescan** y registrar el resultado con fecha, o documentar cualquier barrera de acceso. Revisar las fichas y el sitemap en Search Console.
- El índice de texto y las fichas HTML prerenderizadas cubren el contenido informativo. Las variantes Markdown quedan aplazadas hasta que exista una necesidad concreta que justifique mantenerlas. MCP y las funciones transaccionales quedan fuera del alcance del portfolio.
