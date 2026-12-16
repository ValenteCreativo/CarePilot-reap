# CarePilot · revisión de experiencia comercial

## Resultado

La portada presenta el producto real, sus tres usos principales, una demostración gratuita, planes propuestos y preguntas frecuentes. Las capturas provienen de la aplicación con información ficticia. Los planes se configuran en `src/lib/product/plans.ts`: no hay precios finales, contratación, cobros recurrentes ni restricciones nuevas.

La aplicación concentra las acciones: Hoy agrupa pendientes y completadas; las actividades se pueden editar sin perder su identificador, estado o contexto; Quak abre directamente la conversación; Círculo muestra personas y responsabilidades; Cuenta reúne perfil, suscripción informativa, privacidad, instalación y acceso a ajustes financieros. El resumen clínico ficticio aparece únicamente en la demostración.

## Lenguaje visual

DM Sans, superficies marfil, texto verde profundo y acentos salvia. Acciones principales verdes, controles de 44–50 px, formularios con etiquetas visibles y estados de foco. Radios contenidos, listas legibles y progreso diario. Se redujeron mensajes promocionales dentro del producto y animaciones de entrada que ocultaban momentáneamente el contenido. La navegación móvil conserva Hoy, Agenda, Quak, Círculo y Gastos.

## Archivos

- Portada: `src/components/marketing/mobile-landing.tsx` y `.css`.
- Aplicación: `src/components/care/workspace.tsx`, `chat.tsx`, `circle.tsx`, `account.tsx` y `product.css`.
- Integración visual de Gastos y acceso a ajustes: `src/components/finance/hub.tsx`.
- Planes configurables: `src/lib/product/plans.ts`.
- Metadatos y presentación: `src/app/layout.tsx`, `globals.css`, `app/page.tsx`, `opengraph-image.tsx` y `next.config.ts`.
- Capturas auténticas: `public/images/product/`.

## Validación

- 28 de 28 pruebas existentes aprobadas.
- ESLint, TypeScript y compilación de producción aprobados.
- Tres pasadas: estructura y contenido; composición visual y adaptación; interacciones y detalles finales.
- Navegador real a 320, 390, 768 y 1440 px: portada, Hoy, Agenda, Círculo, Quak, Cuenta, Gastos de ejemplo, acceso a Gastos reales, inicio de sesión y registro. Se corrigió un desbordamiento de Círculo en tableta.
- Edición y persistencia de actividades comprobadas en la demostración. Completar una actividad actualizó el progreso de 33 % a 67 %.
- Quak respondió mediante la integración existente en el origen autorizado. Su propuesta se aplicó únicamente tras confirmación explícita. Se comprobó el regreso a Hoy sin reapertura del diálogo.
- Perfil de cuidado: cambio de nombre conservado después de recargar.
- Instalación: instrucciones alternativas verificadas; manifiesto `standalone`, íconos y servicio disponibles. No se modificó la política de caché ni se almacenan datos médicos autenticados mediante el trabajador de servicio.
- Compilación ejecutada además como servidor local de producción; `/app/gastos`, manifiesto, imágenes y vista previa social respondieron 200. El resumen financiero sin autenticación respondió 401.

## Capturas

Capturas de producto incluidas en el repositorio:

- [Hoy](../public/images/product/hoy.jpg)
- [Gastos de demostración](../public/images/product/gastos.jpg)
- [Quak](../public/images/product/quak.jpg)

Los artefactos locales de antes y después, incluidos Agenda, Círculo, Cuenta, acceso e instalación, están en `output/comercial/antes/` y `output/comercial/despues/`. No forman parte de los archivos de ejecución del producto.

## Límites conservados

No se modificaron servicios, esquemas, autenticación, permisos ni solicitudes de pago de Pey. Los pagos familiares requieren autorización de múltiples beneficiarios; la renovación segura de QR sigue pendiente. No se generaron QR nuevos ni se realizaron pagos. La demostración permanece separada de la actividad financiera real.

La instalación final y el teclado virtual deben comprobarse también en un dispositivo físico: la revisión de navegador valida composición y formularios, pero no sustituye una prueba de Safari o Chrome instalados en un celular.
