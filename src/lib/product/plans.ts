/** Propuesta comercial: no habilita cobros ni restringe funciones. */
export const productPlans = [
    { id: "demo", name: "Demostración", price: "Gratis", description: "Conoce CarePilot con una familia ficticia.", features: ["Actividades y agenda de ejemplo", "Gastos simulados, sin pagos reales"], href: "/app?demo=1", action: "Explorar demostración" },
    { id: "individual", name: "Individual", price: "Precio por definir", description: "Una propuesta para organizar tu cuidado diario.", features: ["Tu plan de actividades y citas", "Conversaciones con Quak"], href: "/signup", action: "Crear mi cuenta" },
    { id: "family", name: "Familiar", price: "Precio por definir", description: "Una propuesta para quienes cuidan en equipo.", features: ["Un círculo con responsabilidades claras", "Gastos y aportaciones compartidas"], href: "/signup", action: "Empezar en equipo" },
] as const;
