# CarePilot: pulido de experiencia y español

- Se conserva la arquitectura, las tareas y comprobantes guardados, el círculo, Quak, Nebius y las compras de prueba.
- Hoy prioriza actividades y un solo progreso. Completar requiere un toque; «Marcar en curso» sigue disponible en el menú. Quak reconoce la acción sin recompensar resultados médicos ni aportaciones económicas.
- La demostración de Elena usa almacenamiento separado y evita sincronizar gastos ficticios o iniciar compras reales.
- Círculo muestra personas y responsabilidades. Gastos distingue registros, reparto local propuesto y aportaciones aún pendientes; CoDi continúa deshabilitado.
- Los textos propios, estados, errores, fechas, accesibilidad, conversación y compras secundarias se presentan en español. Los identificadores internos, códigos monetarios y nombres originales de fuentes externas se conservan.
- Se simplificaron las cotizaciones: importes con etiquetas en español, sin objetos técnicos expuestos en la interfaz.
- La conversación considera el alto visible al abrir el teclado, respeta movimiento reducido y conserva revisión explícita de propuestas.

## Verificación

- Dos rondas visuales en 390 × 844 y revisión de las cinco pantallas principales en escritorio.
- Sin desbordamiento horizontal en Hoy y Gastos a 390 píxeles.
- Completar actividad: progreso al 100 % y persistencia tras recargar.
- Gasto ficticio de $45.02: reparto exacto de $15.01 + $15.01 + $15.00.
- Quak respondió en español; la propuesta solo se agregó al calendario después de «Aplicar al plan».
- Las 21 pruebas existentes pasaron; también el análisis de código y la compilación de producción.
- Capturas locales: `output/pulido-movil/` (Hoy, Agenda, Círculo, Gastos, Quak e inicio).

## Límites

No se realizaron transferencias, altas de cuentas bancarias ni migraciones. CoDi requiere la aprobación y persistencia de aportaciones, cuentas autorizadas y configuración del proveedor. La instalación real en iOS/Android y el teclado del sistema operativo requieren una prueba en dispositivo físico; la revisión de este trabajo utilizó navegador y tamaños de teléfono. La sincronización entre personas autenticadas no se volvió a probar en esta ronda. Las fuentes externas pueden conservar títulos originales.
