# Estrategia de Prerenderizado Estático (SSG) y Actualización de Contenido

## 1. Arquitectura elegida (compatible con GitHub Pages)
El portfolio utiliza **Angular Static Site Generation (`outputMode: "static"`)** configurado en `angular.json` junto con:
- `src/main.server.ts`: punto de entrada para renderizado en build.
- `src/app/app.config.server.ts`: activa `provideServerRendering(withRoutes(serverRoutes))` y ejecuta `PortfolioContentService.load(0)` vía `provideAppInitializer` únicamente en el contexto de build/servidor.
- `src/app/app.routes.server.ts`: prerenderiza `/` (`RenderMode.Prerender`) y deja `**` en `RenderMode.Client`.
- `src/app/app.config.ts`: habilita `provideClientHydration(withEventReplay())` y `provideHttpClient(withFetch())`.

Al compilar (`npm run build`), Angular genera HTML estático prerenderizado directamente en `dist/Portfolio/browser/index.html` y omite cualquier servidor Node persistente (`ignoreServer` activo por `outputMode: "static"`). El resultado se despliega directamente en **GitHub Pages** mediante `.github/workflows/deploy-pages.yml`.

### Evaluación de rutas `/projects/:slug`
Actualmente `src/app/app.routes.ts` redirige `projects/:slug` hacia `/#proyecto-:slug` para abrir el dossier modal dentro de la portada, mientras que `.github/workflows/deploy-pages.yml` publica `dist/Portfolio/browser/index.csr.html` como `404.html` para fallback SPA en GitHub Pages. La infraestructura SSG instalada queda lista para que la issue `#104` active rutas individuales prerenderizadas (`/projects/:slug` con `RenderMode.Prerender` + `getPrerenderParams`) sin cambiar el modelo de despliegue estático.

---

## 2. Obtención de Firestore durante el build y seguridad
Durante `ng build` en CI (`.github/workflows/deploy-pages.yml`), el paso `Create environment.ts from Secret` genera `src/environments/environment.ts` a partir de `secrets.ENV_FILE`.

1. **Sin credenciales privadas de administración**: `PortfolioContentService` utiliza el SDK web público `firebase/firestore/lite` con la configuración pública de cliente (`environment.firebase`), sin Service Accounts ni claves de Firebase Admin.
2. **Sin filtración de datos privados o configuraciones sensibles**:
   - `PortfolioContentService` filtra cualquier documento marcado con `published === false`, `draft === true` o `private === true`.
   - Solo mapea y serializa explícitamente los campos públicos del contrato (`ProjectCard` y `TechCategory`).
   - Las claves de EmailJS nunca se transfieren en `TransferState` ni aparecen en el HTML prerenderizado.
   - `TransferState` (`portfolio-content`) omite `data:` URIs pesados de assets diferidos del modal (`archImage`, `gallery`, `heroImage` duplicado) para mantener `index.html` liviano y evitar inflar la descarga inicial.
3. **Degradación segura sin configuración**: si `environment.ts` contiene valores vacíos (por ejemplo en PRs de forks externos donde `secrets.ENV_FILE` no está disponible), `PortfolioContentService` detecta la ausencia de `projectId`/`apiKey`, omite la llamada a Firestore sin fallar el build y renderiza el estado fallback seguro.
4. **Actualizaciones dinámicas del CMS en el cliente**: tras hidratar desde `TransferState` sin mostrar skeleton ni provocar parpadeos (`loadingState` se mantiene en `false`), el navegador ejecuta una recarga silenciosa en segundo plano contra Firestore. Así, cualquier cambio publicado en el CMS aparece dinámicamente en visitas interactivas incluso antes de regenerar el HTML estático, y las imágenes diferidas del modal quedan completas.

---

## 3. Renderizado semántico y navegación sin JavaScript
- `src/index.html` marca `<html class="... no-js">` por defecto; un script síncrono mínimo en `<head>` cambia `no-js` por `js-enabled` cuando JavaScript está activo.
- Si JavaScript está deshabilitado (`<noscript>` y regla `html.no-js .initial-sketch { display: none !important; }`), el overlay `#initial-loading-sketch` ("Bocetando...") se oculta automáticamente para no bloquear el contenido.
- `LandingPage` renderiza de forma consistente en servidor y cliente las secciones semánticas (`#inicio`, `#sobre-mi`, `#proyectos`, `#contacto`), el stack tecnológico de Firestore (`techStack`) y los expedientes completos de proyectos con enlaces públicos reales (`demoUrl`, `repoUrl`, CV PDF, GitHub, LinkedIn, Instagram y ORIZON).
- En modo interactivo (`html.js-enabled`), se conserva exactamente la experiencia visual de pantalla única ("game viewport"), transiciones GSAP y modales sin errores de hidratación.

---

## 4. Estrategia para regenerar el HTML estático cuando cambie el CMS
Como el sitio se sirve de forma estática en GitHub Pages, los cambios publicados en Firestore se reflejan de dos formas:
1. **En tiempo real para usuarios con JS**: la recarga silenciosa en cliente actualiza el contenido al cargar la aplicación.
2. **En el HTML prerenderizado (para crawlers, `curl` y clientes sin JS)**: se regenera ejecutando nuevamente el workflow `.github/workflows/deploy-pages.yml`, que ya expone `workflow_dispatch`:
   - **Manual**: desde la pestaña *Actions -> Deploy to GitHub Pages -> Run workflow* en GitHub tras editar proyectos o tecnologías en Firestore.
   - **Automatizado desde CMS / Firebase (recomendado para operación continua)**: al publicar un cambio en el panel admin o mediante una Cloud Function `onDocumentWritten` sobre `projects` / `techStack`, invocar la API de GitHub Actions (`POST /repos/Saackboi/portfolio/actions/workflows/deploy-pages.yml/dispatches` con `{"ref": "master"}`) usando un token con permiso `actions:write`.
   - **Periódico opcional**: añadir un trigger `schedule` (por ejemplo diario o semanal) en `deploy-pages.yml` como respaldo por si se edita Firestore directamente desde la consola de Firebase.
