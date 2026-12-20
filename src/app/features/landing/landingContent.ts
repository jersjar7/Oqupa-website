// LAND-W — what the three lateral stories say (Batch R, from the approved prototype's copy).
// Each slide: [chip label, picture, title, line, three points]. The pictures are the
// prototype's views (public/landing/views); see the verification doc for which ones
// should become real screenshots.
export type StorySlide = readonly [label: string, view: string, title: string, text: string, points: readonly string[]]

export const BUSINESS_STORY: readonly StorySlide[] = [
 [
  "Propiedades",
  "w-props",
  "Todo tu inventario, en orden.",
  "Gestiona tus anuncios desde un solo panel, sin perder de vista el estado de cada inmueble.",
  [
   "Publica, edita y pausa tus anuncios.",
   "Aplica cambios a varias propiedades al mismo tiempo.",
   "Consulta los números de cada propiedad."
  ]
 ],
 [
  "Grupos",
  "w-groups",
  "Organiza por proyecto, zona o necesidad.",
  "Agrupa propiedades con el criterio que funciona para tu negocio.",
  [
   "Crea grupos de propiedades.",
   "Administra inventarios de varios proyectos.",
   "Localiza tus anuncios sin buscar en carpetas."
  ]
 ],
 [
  "Equipo",
  "w-team",
  "Cada asesor, su responsabilidad.",
  "Administra tu equipo y distribuye el trabajo desde el panel de negocio.",
  [
   "Incorpora y administra asesores.",
   "Conoce quién tiene cada propiedad.",
   "Coordina responsabilidades en un solo lugar."
  ]
 ],
 [
  "Asignaciones",
  "w-x-assign",
  "Las propiedades, en las manos correctas.",
  "Asigna y reasigna propiedades a tu equipo cuando cambian las responsabilidades.",
  [
   "Distribuye el inventario.",
   "Reasigna la atención sin duplicar anuncios.",
   "Conserva una visión de la cartera."
  ]
 ],
 [
  "Oportunidades",
  "w-leads",
  "Conecta con propietarios que piden ayuda.",
  "Encuentra las solicitudes de propietarios que buscan asesoría inmobiliaria.",
  [
   "Revisa nuevas oportunidades según disponibilidad.",
   "Organiza el seguimiento con tu equipo.",
   "Los propietarios eligen con quién trabajar."
  ]
 ],
 [
  "Contactos",
  "w-contactos",
  "No pierdas el hilo de tus contactos.",
  "Ten a mano las personas y las conversaciones relevantes para tu actividad.",
  [
   "Consulta tus contactos.",
   "Organiza el seguimiento.",
   "Accede desde tu panel de negocio."
  ]
 ],
 [
  "Resumen",
  "w-resumen",
  "Tu negocio de un vistazo.",
  "Revisa la actividad de tus propiedades y tu equipo en un mismo lugar.",
  [
   "Visibilidad de los anuncios activos.",
   "Consulta actividad y oportunidades.",
   "Accede a cada área del negocio."
  ]
 ],
 [
  "Tu página",
  "w-vitset",
  "Dale identidad a tu vitrina.",
  "Configura cómo se presenta tu negocio al público en Oqupa.",
  [
   "Administra tu página profesional.",
   "Comparte tu enlace y código QR.",
   "Muestra lo que ofrece tu equipo."
  ]
 ]
]

export const ANALYTICS_STORY: readonly StorySlide[] = [
 [
  "Vista general",
  "w-an-general",
  "Todo lo que ocurre en tu cartera.",
  "Entiende el alcance, el interés y los cambios en el tiempo sin reunir datos manualmente.",
  [
   "Impresiones y aperturas de tus publicaciones.",
   "Evolución de los resultados.",
   "Panorama de la cartera."
  ]
 ],
 [
  "Distritos",
  "w-an-map",
  "¿De dónde viene el interés?",
  "Identifica desde qué distritos llegan las personas interesadas en tus propiedades mediante ubicación aproximada.",
  [
   "Consulta la distribución geográfica del interés.",
   "Compara el alcance por zona.",
   "Sin compartir la ubicación exacta de los usuarios."
  ]
 ],
 [
  "Demanda",
  "w-an-demand",
  "Lo que el mercado está mirando.",
  "Observa los patrones de búsqueda y el interés en tu inventario.",
  [
   "Conoce qué llama la atención.",
   "Utiliza los datos para orientar tus decisiones.",
   "Consulta tendencias de actividad."
  ]
 ],
 [
  "Por propiedad",
  "w-an-listing",
  "Cada propiedad tiene su historia.",
  "Revisa los resultados de un inmueble de manera individual.",
  [
   "Consulta sus números.",
   "Compara resultados a lo largo del tiempo.",
   "Identifica publicaciones que requieren atención."
  ]
 ],
 [
  "Informe",
  "w-an-ownerreport",
  "Resultados que puedes compartir.",
  "Prepara informes para mostrar a los propietarios cómo se está moviendo su anuncio.",
  [
   "Presenta resultados con claridad.",
   "Comparte informes desde Oqupa.",
   "Mantén al propietario informado."
  ]
 ]
]

export const AI_STORY: readonly StorySlide[] = [
 [
  "Conectar IA",
  "w-ia-add",
  "Conecta la IA que ya utilizas.",
  "Usa conexiones de IA compatibles para que tu propia herramienta pueda ayudarte con tu trabajo inmobiliario.",
  [
   "Conexiones compatibles con ChatGPT y Claude.",
   "Acceso bajo tu autorización.",
   "El alcance se limita a tu cuenta."
  ]
 ],
 [
  "Permisos",
  "w-ia-detail",
  "Decide hasta dónde puede llegar.",
  "Controla por área si tu IA puede ver datos, preparar cambios o ejecutarlos, según tus permisos.",
  [
   "Solo propiedades dentro de tu alcance.",
   "Permisos de lectura, preparación y ejecución.",
   "Pausa o desconecta cuando quieras."
  ]
 ],
 [
  "Aprobaciones",
  "w-ia-ap-list",
  "Revisa antes de ejecutar.",
  "Mantén bajo tu control las acciones que necesitan confirmación.",
  [
   "Consulta las acciones pendientes.",
   "Autoriza o rechaza según corresponda.",
   "Conserva el control sobre tus cambios."
  ]
 ],
 [
  "Actividad",
  "w-ia-act-detail",
  "Sabe qué hizo tu IA.",
  "Consulta el registro de actividad y revisa las operaciones realizadas.",
  [
   "Historial de actividad.",
   "Detalle de los cambios.",
   "Opciones de deshacer donde corresponda."
  ]
 ]
]
