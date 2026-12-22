// Example homes. Every price and home here is invented and marked on the page as an example.
import fachada from './img/fachada.webp'; import patio from './img/patio.webp'; import edificio from './img/edificio.webp'; import sala from './img/sala.webp'
import cocina from './img/cocina.webp'; import dormitorio from './img/dormitorio.webp'; import terreno from './img/terreno.webp'
import blanca from './img/casa-blanca.webp'; import jardin from './img/casa-jardin.webp'; import piscina from './img/casa-piscina.webp'; import madera from './img/casa-madera.webp'
// m: metres east and south of the example house, on the map of the city
export const HOMES = [
  { id: 'mia', t: 'Casa', zone: 'Piura', op: 'v', pin: 'US$ 165k', price: 'US$ 165,000', specs: '3 hab. · 3 baños · 216 m²', imgs: [fachada, sala, cocina, dormitorio], main: true, m: [-24, -24] },
  { id: 'grau', t: 'Casa', zone: 'Club Grau', op: 'v', pin: 'US$ 142k', price: 'US$ 142,000', specs: '4 hab. · 3 baños · 190 m²', imgs: [patio, sala], m: [232, -168] },
  { id: 'vecinal', t: 'Departamento', zone: 'Unidad Vecinal', op: 'v', pin: 'US$ 98k', price: 'US$ 98,000', specs: '3 hab. · 2 baños · 104 m²', imgs: [edificio, cocina, dormitorio], m: [262, 176] },
  { id: 'chipe', t: 'Casa', zone: 'Clarke', op: 'v', pin: 'US$ 118k', price: 'US$ 118,000', specs: '4 hab. · 2 baños · 170 m²', imgs: [jardin, cocina], m: [72, 200] },
  { id: 'clarke', t: 'Casa', zone: 'Clarke', op: 'v', pin: 'US$ 86k', price: 'US$ 86,000', specs: '3 hab. · 1 baño · 120 m²', imgs: [blanca, dormitorio], m: [62, -197] },
  { id: 'centro', t: 'Departamento', zone: 'Club Grau', op: 'v', pin: 'US$ 104k', price: 'US$ 104,000', specs: '2 hab. · 2 baños · 92 m²', imgs: [sala, dormitorio], m: [352, 56] },
  { id: 'a1', t: 'Departamento', zone: 'Clarke', op: 'a', pin: 'S/. 1,850/mes', price: 'S/. 1,850', per: '/mes', specs: '2 hab. · 2 baños · 92 m²', imgs: [sala, dormitorio], m: [126, -158] },
  { id: 'a2', t: 'Casa', zone: 'Club Grau', op: 'a', pin: 'S/. 2,900/mes', price: 'S/. 2,900', per: '/mes', specs: '3 hab. · 3 baños · 180 m²', imgs: [piscina, cocina], m: [314, -160] },
  { id: 'a3', t: 'Departamento', zone: 'Unidad Vecinal', op: 'a', pin: 'S/. 1,200/mes', price: 'S/. 1,200', per: '/mes', specs: '2 hab. · 1 baño · 70 m²', imgs: [cocina, edificio], m: [246, 122] },
  { id: 'a4', t: 'Casa', zone: 'Clarke', op: 'a', pin: 'S/. 1,600/mes', price: 'S/. 1,600', per: '/mes', specs: '3 hab. · 2 baños · 130 m²', imgs: [patio, dormitorio], m: [-12, 132] },
  { id: 'a5', t: 'Departamento', zone: 'Unidad Vecinal', op: 'a', pin: 'S/. 1,450/mes', price: 'S/. 1,450', per: '/mes', specs: '2 hab. · 1 baño · 78 m²', imgs: [dormitorio, sala], m: [348, 70] },
]
// g: longitude, latitude. k/w: the region it is shown in on the trip and the spot there. s: which stop of the trip
export const PERU = [
  { id: 'miraflores', t: 'Departamento', zone: 'Miraflores, Lima', op: 'v', pin: 'US$ 245k', price: 'US$ 245,000', specs: '2 hab. · 2 baños · 88 m²', imgs: [edificio, sala, cocina], g: [-77.03, -12.12], k: 'lima', w: [4.2, 24.6, 1.5] },
  { id: 'cayma', t: 'Casa', zone: 'Cayma, Arequipa', op: 'v', pin: 'US$ 198k', price: 'US$ 198,000', specs: '4 hab. · 3 baños · 210 m²', imgs: [madera, sala, dormitorio], g: [-71.55, -16.38], k: 'arequipa', w: [-7, 7, 2] },
  { id: 'sanblas', t: 'Casa', zone: 'San Blas, Cusco', op: 'a', pin: 'S/. 2,800/mes', price: 'S/. 2,800', per: '/mes', specs: '3 hab. · 2 baños · 140 m²', imgs: [patio, dormitorio], g: [-71.97, -13.51], k: 'cusco', w: [6, 8, -2] },
  { id: 'iquitos', t: 'Casa', zone: 'Iquitos', op: 'v', pin: 'US$ 64k', price: 'US$ 64,000', specs: '3 hab. · 1 baño · 110 m²', imgs: [jardin, cocina], g: [-73.25, -3.75], k: 'iquitos', w: [-1, 7, 0] },
  { id: 'trujillo', t: 'Departamento', zone: 'Trujillo', op: 'a', pin: 'S/. 1,600/mes', price: 'S/. 1,600', per: '/mes', specs: '2 hab. · 2 baños · 85 m²', imgs: [sala, dormitorio], g: [-78.9, -8.13] },
  { id: 'puno', t: 'Casa', zone: 'Puno', op: 'v', pin: 'US$ 72k', price: 'US$ 72,000', specs: '3 hab. · 2 baños · 130 m²', imgs: [blanca, cocina], g: [-70.3, -15.75] },
  { id: 'terreno', t: 'Terreno', zone: 'Piura', op: 'v', pin: 'US$ 38k', price: 'US$ 38,000', specs: '200 m² · 10 m de frente', imgs: [terreno], g: [-80.35, -5.19] },
]
export const OPENED = [2, 1, 3, 2, 4, 6, 5, 3, 2, 3, 4, 5, 8, 6, 3, 3, 2, 4, 6, 9, 7, 4, 3, 5, 4, 7, 11, 8, 5, 6]
export const MONTH = OPENED.map((n) => n / 11 * 5)
const f = import.meta.glob('./img/p/*.webp', { import: 'default', eager: true, query: '?url' })
export const view = (n) => f[`./img/p/${n}.webp`]
// The approved words of the three stories (Oqupa-website, landingContent.ts): label, screen, title, line, points
export const NEGOCIO = [
  ['Propiedades', 'w-props', 'Todo tu inventario, en orden.', 'Gestiona tus anuncios desde un solo panel, sin perder de vista el estado de cada inmueble.', ['Publica, edita y pausa tus anuncios.', 'Aplica cambios a varias propiedades al mismo tiempo.', 'Consulta los números de cada propiedad.']],
  ['Grupos', 'w-groups', 'Organiza por proyecto, zona o necesidad.', 'Agrupa propiedades con el criterio que funciona para tu negocio.', ['Crea grupos de propiedades.', 'Administra inventarios de varios proyectos.', 'Localiza tus anuncios sin buscar en carpetas.']],
  ['Equipo', 'w-team', 'Cada asesor, su responsabilidad.', 'Administra tu equipo y distribuye el trabajo desde el panel de negocio.', ['Incorpora y administra asesores.', 'Conoce quién tiene cada propiedad.', 'Coordina responsabilidades en un solo lugar.']],
  ['Asignaciones', 'w-x-assign', 'Las propiedades, en las manos correctas.', 'Asigna y reasigna propiedades a tu equipo cuando cambian las responsabilidades.', ['Distribuye el inventario.', 'Reasigna la atención sin duplicar anuncios.', 'Conserva una visión de la cartera.']],
  ['Oportunidades', 'w-leads', 'Conecta con propietarios que piden ayuda.', 'Encuentra las solicitudes de propietarios que buscan asesoría inmobiliaria.', ['Revisa nuevas oportunidades según disponibilidad.', 'Organiza el seguimiento con tu equipo.', 'Los propietarios eligen con quién trabajar.']],
  ['Contactos', 'w-contactos', 'No pierdas el hilo de tus contactos.', 'Ten a mano las personas y las conversaciones relevantes para tu actividad.', ['Consulta tus contactos.', 'Organiza el seguimiento.', 'Accede desde tu panel de negocio.']],
  ['Resumen', 'w-resumen', 'Tu negocio de un vistazo.', 'Revisa la actividad de tus propiedades y tu equipo en un mismo lugar.', ['Visibilidad de los anuncios activos.', 'Consulta actividad y oportunidades.', 'Accede a cada área del negocio.']],
  ['Tu página', 'w-vitset', 'Dale identidad a tu vitrina.', 'Configura cómo se presenta tu negocio al público en Oqupa.', ['Administra tu página profesional.', 'Comparte tu enlace y código QR.', 'Muestra lo que ofrece tu equipo.']],
]
export const ANALITICA = [
  ['Vista general', 'w-s-an', 'Todo lo que ocurre en tu cartera.', 'Entiende el alcance, el interés y los cambios en el tiempo sin reunir datos manualmente.', ['Impresiones y aperturas de tus publicaciones.', 'Evolución de los resultados.', 'Panorama de la cartera.']],
  ['Distritos', 'w-an-map', '¿De dónde viene el interés?', 'Identifica desde qué distritos llegan las personas interesadas en tus propiedades mediante ubicación aproximada.', ['Consulta la distribución geográfica del interés.', 'Compara el alcance por zona.', 'Sin compartir la ubicación exacta de los usuarios.']],
  ['Demanda', 'w-an-demand', 'Lo que el mercado está mirando.', 'Observa los patrones de búsqueda y el interés en tu inventario.', ['Conoce qué llama la atención.', 'Utiliza los datos para orientar tus decisiones.', 'Consulta tendencias de actividad.']],
  ['Por propiedad', 'w-an-listing', 'Cada propiedad tiene su historia.', 'Revisa los resultados de un inmueble de manera individual.', ['Consulta sus números.', 'Compara resultados a lo largo del tiempo.', 'Identifica publicaciones que requieren atención.']],
  ['Informe', 'w-an-ownerreport', 'Resultados que puedes compartir.', 'Prepara informes para mostrar a los propietarios cómo se está moviendo su anuncio.', ['Presenta resultados con claridad.', 'Comparte informes desde Oqupa.', 'Mantén al propietario informado.']],
]
export const IA = [
  ['Conectar IA', 'w-ia-add', 'Conecta la IA que ya utilizas.', 'Usa conexiones de IA compatibles para que tu propia herramienta pueda ayudarte con tu trabajo inmobiliario.', ['Conexiones compatibles con ChatGPT y Claude.', 'Acceso bajo tu autorización.', 'El alcance se limita a tu cuenta.']],
  ['Permisos', 'w-ia-detail', 'Decide hasta dónde puede llegar.', 'Controla por área si tu IA puede ver datos, preparar cambios o ejecutarlos, según tus permisos.', ['Solo propiedades dentro de tu alcance.', 'Permisos de lectura, preparación y ejecución.', 'Pausa o desconecta cuando quieras.']],
  ['Aprobaciones', 'w-ia-ap-list', 'Revisa antes de ejecutar.', 'Mantén bajo tu control las acciones que necesitan confirmación.', ['Consulta las acciones pendientes.', 'Autoriza o rechaza según corresponda.', 'Conserva el control sobre tus cambios.']],
  ['Actividad', 'w-ia-act-detail', 'Sabe qué hizo tu IA.', 'Consulta el registro de actividad y revisa las operaciones realizadas.', ['Historial de actividad.', 'Detalle de los cambios.', 'Opciones de deshacer donde corresponda.']],
]
export const CHAT = [['in', 'Hola, estoy buscando una casa en Castilla. ¿Puedo verla el sábado?'], ['out', '¡Hola! Claro. Tenemos disponibilidad el sábado a las 10:00 o a las 11:30. ¿Qué horario prefieres?'], ['in', 'A las 10:00, por favor.'], ['out', 'Perfecto, tu visita queda agendada para el sábado a las 10:00. El asesor recibirá el aviso.']]
