# Estrategia de Prerenderizado Estático (SSG) y Actualización de Contenido

## 1. Arquitectura elegida (compatible con GitHub Pages)
El portfolio utiliza **Angular Static Site Generation (`outputMode: "static"`)** configurado en `angular.json` junto con:
- `src/main.server.ts`: punto de entrada para renderizado en build.
- `src/app/app.config.server.ts`: activa `provideServerRendering(withRoutes(serverRoutes))` y ejecuta `PortfolioContentService.load(0)` vía `provideAppInitializer` únicamente en el contexto de build/servidor.
- `src/app/app.routes.server.ts`: prerenderiza `/` y `/projects/:slug`. `getPrerenderParams` usa el mismo catálogo público filtrado que la galería y valida que todos los slugs sean únicos y aptos para una URL.
- `src/app/app.config.ts`: habilita `provideClientHydration(withEventReplay())` y `provideHttpClient(withFetch())`.

Al compilar (`npm run build`), Angular genera HTML estático prerenderizado directamente en `dist/Portfolio/browser/index.html` y omite cualquier servidor Node persistente (`ignoreServer` activo por `outputMode: "static"`). El resultado se despliega directamente en **GitHub Pages** mediante `.github/workflows/deploy-pages.yml`.

### Evaluación de rutas `/projects/:slug`
Cada ficha pública se genera en `dist/Portfolio/browser/projects/<slug>/index.html`. La URL canónica incluye la barra final que GitHub Pages usa para los directorios. La galería enlaza directamente a estas fichas y conserva el dossier modal al pulsar la tarjeta o visitar un enlace existente `/#proyecto-<slug>`.

`npm run build` ejecuta `tools/finalize-static-site.mjs` para comprobar que las fichas prerenderizadas, los metadatos y los enlaces coincidan, y generar `dist/Portfolio/browser/sitemap.xml` con la portada y las fichas canónicas. El catálogo no ofrece una fecha de modificación. Para las portadas almacenadas como imágenes inline, el proceso también genera una imagen pública apta para Open Graph a partir del HTML de la ficha.

GitHub Pages sirve `404.html` para rutas inexistentes. Prueba un acceso directo, una recarga y un enlace de la galería sin JavaScript al validar el artefacto. Después de desplegar, envía el sitemap y comprueba una URL de proyecto en Google Search Console.

---

## 2. Política de error/fallback, obtención de Firestore y seguridad
Durante `ng build` en CI (`.github/workflows/deploy-pages.yml`), el paso `Create environment.ts from Secret` genera `src/environments/environment.ts` a partir de `secrets.ENV_FILE`, y en despliegues de producción (`push` o `workflow_dispatch` sobre `master`) activa `REQUIRE_PRERENDER_CONTENT=true`.

1. **Política fail-closed en release/prerender configurado**:
   - Si `!isBrowser` y `PRERENDER_STRICT_POLICY` (`environment.production` o `REQUIRE_PRERENDER_CONTENT=true`) está activo sin configuración válida de Firebase, el build aborta con error explícito para no publicar HTML vacío.
   - Si `!isBrowser` y existe configuración Firebase, cualquier fallo de consulta a Firestore o catálogo vacío (`projects.length === 0 || techStack.length === 0`) lanza excepción y detiene el build.
   - En builds no productivos sin secretos (ej. PRs de forks con `environment.example.ts`), degrada de forma controlada y serializa el estado fallback en `TransferState` (`loading: false`, `projects: []`) para evitar divergencias de hidratación en el navegador.
2. **Límites de verificación de seguridad Firestore (aceptación pendiente)**:
   - `PortfolioContentService` utiliza el SDK web público `firebase/firestore/lite` con la configuración de cliente (`environment.firebase`), sin Service Accounts ni claves de Firebase Admin.
   - **`firestore.rules` no está versionado en este repositorio**: las reglas públicas de solo lectura en Firestore no pudieron verificarse desde el código versionado.
   - **Límite sobre filtrado de publicados/sensibles**: en el código cliente/SSG se conservan únicamente las colecciones públicas (`projects` y `techStack`) y los campos que la app pública ya presenta, aplicando un filtro defensivo best-effort (`published !== false`, `draft !== true`, `private !== true`). Dado que la configuración real de reglas y esquema en Firebase no está versionada en el repo, **no se puede afirmar desde el código público que el build o Firestore impidan la exposición de borradores/datos sensibles si existieran documentos sin esas banderas o reglas permisivas**.
   - **Estado de aceptación de seguridad**: **Pendiente** de verificación externa sobre las `firestore.rules` desplegadas en Firebase.
3. **Configuración de EmailJS**: las claves de EmailJS en `environment` no se incluyen en `TransferState` ni en el markup prerenderizado de `index.html`.
4. **Actualizaciones dinámicas del CMS en el cliente**: tras hidratar desde `TransferState`, el navegador actualiza el catálogo en segundo plano y completa las imágenes diferidas del modal. Los enlaces a fichas estáticas solo se habilitan para los slugs del catálogo usado al prerenderizar. Agregar o cambiar un slug requiere un nuevo despliegue.

---

## 3. Tamaño del HTML prerenderizado (`index.html` vs `index.csr.html`)
Medición local sobre `dist/Portfolio/browser`:
- `index.csr.html` (shell vacío sin contenido): **19,685 bytes** (~5.5 KB gzip).
- `index.html` (prerenderizado completo): **353,634 bytes** (~129.6 KB gzip).
  - **~148.6 KB** corresponden a 16 bloques `<style>` de encapsulación Angular SSR y capas `@property` generadas por Tailwind v4 `@reference`, además de critical CSS inline.
  - **~122.2 KB** corresponden a la imagen de portada `data:image/...` almacenada en Firestore para `orizon-page` (presente una sola vez en `<img data-ssr-img>`; se eliminó la copia duplicada en `TransferState` usando el marcador `__SSR_DOM__` restaurado antes de hidratar, reduciendo `ng-state` de 143 KB a **21.1 KB**).
  - **~54 KB** corresponden al markup semántico completo de portada, perfil, stack tecnológico, 6 expedientes de proyectos y contacto.

---

## 4. Renderizado semántico y navegación sin JavaScript
- `src/index.html` marca `<html class="... no-js">` por defecto; un script síncrono mínimo en `<head>` cambia `no-js` por `js-enabled` cuando JavaScript está activo.
- Si JavaScript está deshabilitado (`<noscript>` y regla `html.no-js .initial-sketch { display: none !important; }`), el overlay `#initial-loading-sketch` ("Bocetando...") se oculta automáticamente para no bloquear el contenido.
- `ProjectGalleryComponent` omite la capa skeleton y `aria-hidden="true"` cuando `isActive` es `false` (prerender y vista sin JS), manteniendo todas las tarjetas y enlaces accesibles.
- `LandingPage` renderiza de forma consistente en servidor y cliente las secciones semánticas (`#inicio`, `#sobre-mi`, `#proyectos`, `#contacto`), el stack tecnológico de Firestore (`techStack`) y los expedientes completos de proyectos con enlaces públicos reales (`demoUrl`, `repoUrl`, CV PDF, GitHub, LinkedIn, Instagram y ORIZON).

---

## 5. Estrategia para regenerar el HTML estático cuando cambie el CMS
1. **En tiempo real para usuarios con JS**: la recarga silenciosa en cliente actualiza el contenido al cargar la aplicación.
2. **En el HTML prerenderizado (para crawlers, `curl` y clientes sin JS)**: se regenera ejecutando nuevamente `.github/workflows/deploy-pages.yml` sobre `master`:
   - `workflow_dispatch` habilitado de forma segura en los pasos `Upload Pages Artifact` y `deploy` únicamente cuando `github.ref == 'refs/heads/master'`, manteniendo la protección del entorno `github-pages` sin desplegar desde ramas secundarias ni PRs.
   - Puede dispararse manualmente desde *Actions -> Deploy to GitHub Pages -> Run workflow* o mediante la API de GitHub Actions desde el panel admin / Cloud Function al publicar cambios en Firestore.
