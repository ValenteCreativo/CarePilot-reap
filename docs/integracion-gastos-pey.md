# Gastos y aportaciones con Pey

Implementación local. Sin commit, push ni despliegue durante esta integración.

## Experiencia

- Gastos muestra un resumen, aportaciones pendientes, gastos recientes y una sola acción principal.
- Registrar gasto y dividirlo utiliza centavos exactos. La persona que pagó registra el gasto con su identidad autenticada; las demás personas aceptan su parte desde su propia cuenta.
- La pantalla de CoDi muestra importe y beneficiario, consulta el QR original que devuelve el backend y espera la verificación del proveedor. No genera imágenes QR ni confirma pagos desde el navegador.
- Cuentas receptoras, vinculación de gastos, estado de CoDi, cierre de sesión y consulta de la prueba autorizada están en ajustes.
- Se retiraron las interfaces antiguas de compra. Sus rutas llevan a Gastos o Quak; las búsquedas de productos continúan en Quak.
- Los gastos ficticios no consultan los endpoints financieros ni generan solicitudes. Los registros locales anteriores permanecen accesibles sin convertirlos automáticamente en cobros.

## Contrato integrado

- GET `/api/care/pay/overview`
- POST `/api/care/pay/expenses`, con identificador estable para evitar duplicar un envío ambiguo.
- POST `/api/care/pay/contributions/[id]/approve`
- POST `/api/care/pay/payments`, únicamente con contributionId.
- GET `/api/care/pay/payments/[id]`, para verificar el estado.
- Cuentas y cuenta receptora del gasto, mediante los endpoints del agente de pagos.
- GET `/api/care/pay/operator-demo`, solo para un operador autorizado por configuración; consulta la solicitud existente, sin emitir otra.

## Verificación

Se probaron en navegador, a 390 × 844, registro de $72.03, división exacta en tres partes de $24.01 y persistencia al cambiar de cuenta. Un segundo integrante aceptó su aportación; quedó APPROVED en el backend, con pago bloqueado por permisos pendientes. Se verificó el cierre de sesión y el aislamiento de la demostración. Los datos temporales de interfaz se retiraron, sin llamadas a Pey.

También se revisaron Hoy, Agenda, Círculo, Quak y Gastos. No hubo desbordamiento horizontal en Gastos ni en el detalle de la aportación. Capturas con datos de prueba: `output/pey-integrado/`.

Las 28 pruebas automatizadas, el análisis de código, TypeScript y la compilación de producción pasaron. Las pruebas de estados pendiente, vencido y confirmado son simuladas y están identificadas como tales; no demuestran una liquidación real.

## Límites vigentes

Los permisos para múltiples beneficiarios siguen sin verificar. El QR de un centavo autorizado previamente corresponde a un beneficiario de prueba y no se usa como destino de ninguna aportación familiar. No se generaron QR nuevos ni se ejecutaron transferencias en esta integración.

La regeneración de solicitudes vencidas permanece deshabilitada: el backend mantiene una solicitud por aportación y debe manejar de forma segura confirmaciones tardías antes de permitir otra. La interfaz no simula esa capacidad. La consulta de la prueba autorizada requiere un operador y un plan expresamente habilitados en el servidor.
