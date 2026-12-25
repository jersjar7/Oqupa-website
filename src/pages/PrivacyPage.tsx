import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useScrollToHash } from '@/hooks/useScrollToHash'
import { privacyLastUpdated } from '@/lib/legalLastUpdated'
import { openCookieSettings } from '@/lib/cookieSettings'
import { COOKIE_CHOICES_SWITCH } from '@/components/consent/cookieChoicesSwitch'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import Button from '@/app/components/ui/Button'
import { H3, LegalLayout, LINK, P, Section, UL } from './legal/LegalLayout'

// Rewritten 2026-12-12 (build plan F-11, Jerson: the legal text comes from a
// lawyer-role agent protecting Oqupa, on the pattern of US companies operating
// abroad). Adds what the owner/agent tools do with personal data — share links
// and link pictures, owner reports, interested buyers and visits, Google
// Calendar (with Google's Limited Use statement), what Oqupa keeps after a
// listing is removed (ADR-081 and its addendum), our own mail sender (ADR-079)
// and push notifications — and keeps every item Peru's reglamento
// (DS 016-2024-JUS art. 6.1) requires. Full record, reasoning and review rounds:
// Oqupa-Platform docs/legal/2026-12-12-privacy-and-terms.md.

function Mail() {
  return (
    <a href="mailto:admin@oqupa.com" className={LINK}>
      admin@oqupa.com
    </a>
  )
}

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LINK}>
      {children}
    </a>
  )
}

const CONTENTS: Array<[string, string]> = [
  ['responsable', 'Quién es Responsable de tus Datos'],
  ['datos', 'Información que Recopilamos'],
  ['camara', 'Uso de la Cámara y de tus Fotos'],
  ['ubicacion', 'Uso de la Ubicación'],
  ['notificaciones', 'Notificaciones y Correos'],
  ['pagos', 'Procesamiento de Pagos'],
  ['usos', 'Cómo Usamos tu Información'],
  ['seguridad', 'Almacenamiento y Seguridad'],
  ['terceros', 'Servicios de Terceros'],
  ['compartir', 'Con Quién Compartimos tus Datos'],
  ['transferencias', 'Transferencia Internacional (Flujo Transfronterizo)'],
  ['eliminacion', 'Eliminación de Cuenta y Datos'],
  ['conservacion', 'Plazo de Conservación'],
  ['automatizadas', 'Decisiones Automatizadas'],
  ['derechos', 'Tus Derechos (Ley 29733 - Perú)'],
  ['menores', 'Privacidad de los Niños'],
  ['cambios', 'Cambios a esta Política'],
  ['contacto', 'Contáctanos'],
]

export default function PrivacyPage() {
  // Sets the title, the description and — the part that matters for search —
  // a canonical link. Every route serves the same index.html, so without one
  // Google sees this page and the homepage as the same document.
  useDocumentMeta({
    title: 'Política de privacidad - Oqupa',
    description: 'Cómo Oqupa recoge, usa y protege tus datos personales.',
    url: 'https://oqupa.com/privacy',
  })

  // "Más información" in the cookie banner links to /privacy#cookies; every
  // section has its own anchor too.
  useScrollToHash()

  // DISC-13: with "Elegir cookies" on, Meta is its own purpose (Anuncios) and
  // Google Analytics another (Medición); off, both are "de medición", as live.
  const choicesOn = useCapabilitySwitch(COOKIE_CHOICES_SWITCH)
  const metaCookies = choicesOn ? 'las cookies de anuncios' : 'las cookies de medición'

  return (
    <LegalLayout
      title="Política de privacidad"
      updated={<>Última actualización: {privacyLastUpdated}</>}
      contents={CONTENTS}
    >
        <div>
          <p>
            Esta política explica qué datos personales trata Oqupa cuando usas la aplicación, el
            sitio web oqupa.com y los demás servicios de Oqupa (el &quot;Servicio&quot;), para qué
            los usa, con quién los comparte, cuánto tiempo los guarda y cómo puedes ejercer tus
            derechos. El uso del Servicio también se rige por nuestros{' '}
            <Link to="/terms" className={LINK}>
              Términos de Servicio
            </Link>
            .
          </p>
        </div>

        {/* 1 — identity of the controller (DS 016-2024-JUS art. 6.1 items 1
            and 4, art. VII 7.1–7.2.1). The postal address is deliberately not
            published yet (Jerson, 2026-11-01); see the docs file. */}
        <Section id="responsable" title="1. Quién es Responsable de tus Datos">
          <P>
            El responsable del tratamiento de tus datos personales y titular de las bases de datos
            donde se guardan es <strong>Oqupa LLC</strong>, una sociedad de responsabilidad limitada
            registrada en Utah, Estados Unidos (número de registro 14625444-0160). Oqupa LLC no
            tiene establecimiento en el Perú, pero ofrece Oqupa a personas que están en el Perú;
            por eso cumple la <strong>Ley N° 29733</strong>, Ley de Protección de Datos Personales,
            y su Reglamento (Decreto Supremo N° 016-2024-JUS).
          </P>
          <P>
            Para cualquier asunto sobre tus datos — revocar tu consentimiento, ejercer tus derechos
            o hacer una consulta — escríbenos a <Mail />. La sección 18 indica quién nos representa
            en el Perú.
          </P>

          <H3 id="bases-de-datos">Bases de datos personales</H3>
          <P>Tus datos se guardan en las siguientes bases de datos personales de Oqupa LLC:</P>
          <UL>
            <li>
              <strong>Usuarios:</strong> cuentas, perfiles, publicaciones, guardados, interesados y
              visitas, informes para dueños, notificaciones, correos enviados y la actividad dentro
              de Oqupa.
            </li>
            <li>
              <strong>Asesores inmobiliarios:</strong> solicitudes para ser asesor, los anuncios en
              los que cada asesor ofrece su ayuda y la conexión con Google Calendar, si la activa.
            </li>
            <li>
              <strong>Pagos:</strong> registros de las compras (sin datos de tarjetas).
            </li>
          </UL>
          <P>
            Estamos realizando las gestiones para inscribir estas bases de datos en el Registro
            Nacional de Protección de Datos Personales. Publicaremos aquí sus códigos de inscripción
            cuando estén asignados.
          </P>
        </Section>

        {/* 2 — what is collected; required vs optional (art. 6.1 items 5–6) */}
        <Section id="datos" title="2. Información que Recopilamos">
          <P>Recopilamos la siguiente información cuando utilizas Oqupa:</P>
          <UL>
            <li>
              <strong>Datos de tu cuenta:</strong> nombre, correo electrónico, número de teléfono
              (verificado con un código por SMS), foto de perfil si la agregas, y el proveedor con
              el que inicias sesión (correo, Google o Apple).
            </li>
            <li>
              <strong>Tus publicaciones:</strong> la dirección y la ubicación de la propiedad, sus
              características, precio, fotos y descripción, y sus cambios (por ejemplo, el historial
              de precios).
            </li>
            <li>
              <strong>Ubicación:</strong> para centrar el mapa, elegir la ubicación de una propiedad
              que publicas y contar en qué distrito están quienes miran un anuncio (ver la sección
              4). No rastreamos la ubicación de forma continua ni en segundo plano.
            </li>
            <li>
              <strong>Identificador del dispositivo para notificaciones:</strong> utilizado
              únicamente para enviarte notificaciones push relacionadas con tu cuenta, tus
              publicaciones y los anuncios que guardaste.
            </li>
            <li>
              <strong>Metadatos de pagos:</strong> cuando realizas una compra dentro de Oqupa (por
              ejemplo, un destacado), almacenamos el identificador de la transacción, el monto, el
              método de pago (tarjeta, Link, Apple Pay o Google Pay) y el estado del pago.{' '}
              <strong>
                No almacenamos información de tarjetas de crédito ni datos financieros sensibles
              </strong>{' '}
              — esta información es procesada directamente por Stripe.
            </li>
            <li>
              <strong>Actividad en Oqupa:</strong> qué anuncios ves y guardas, qué contactos pides,
              cómo llegaste a un anuncio (por ejemplo, desde un enlace compartido por WhatsApp), las
              zonas del mapa que buscas (convertidas en distritos) y tus respuestas a encuestas, por
              ejemplo la encuesta que aparece al marcar una propiedad como vendida o alquilada.
            </li>
            <li>
              <strong>Interesados y visitas:</strong> cuando pides el contacto de un anuncio o tocas
              WhatsApp, registramos que hubo un interesado en ese anuncio, cuándo y cómo llegó. Si
              un asesor inmobiliario agenda una visita contigo, guardamos la fecha, la hora, la
              propiedad y el nombre que él anotó.
            </li>
            <li>
              <strong>Informes para dueños:</strong> si creas un informe, guardamos el anuncio, el
              nombre de la persona para quien es (si lo escribes) y cuántas veces se abrió. Si abres
              un informe, consulta la sección 10.
            </li>
            <li>
              <strong>Google Calendar:</strong> solo si eres asesor inmobiliario y decides
              conectarlo (ver la sección 9).
            </li>
            <li>
              <strong>Mensajes que nos envías:</strong> reportes de anuncios, reportes de problemas,
              solicitudes para ser asesor y lo que nos escribes por correo o WhatsApp.
            </li>
            <li>
              <strong>Datos técnicos:</strong> dirección IP, tipo y modelo de dispositivo, sistema
              operativo, versión de la app, identificadores de la instalación, informes de errores y
              datos de rendimiento, que recibimos de forma automática al usar el Servicio, y los
              registros técnicos de nuestros servidores.
            </li>
          </UL>

          {/* DS 016-2024-JUS art. 6.1 items 5 and 6: which answers are
              required, and what happens if you don't give them */}
          <H3 id="datos-obligatorios">Qué datos son obligatorios</H3>
          <P>
            Puedes explorar el mapa y ver anuncios sin crear una cuenta. En ese caso no te pedimos
            nombre, correo ni teléfono, pero sí recibimos los datos técnicos y de uso descritos
            arriba (y, en la app para Android, el identificador publicitario; ver la sección 9).
            Para crear una cuenta necesitas un correo electrónico y una contraseña, o
            iniciar sesión con Google o Apple; sin ellos no podemos crearla. Para publicar un anuncio
            o ver el contacto de un anunciante también debes confirmar tu correo y verificar tu
            número de teléfono; si no lo haces, puedes seguir explorando, pero no podrás publicar ni
            contactar. La foto de perfil, el acceso a tu ubicación, las notificaciones, las
            encuestas y la conexión con Google Calendar son opcionales: si no los das, Oqupa funciona
            igual, salvo la función concreta que depende de ellos.
          </P>
        </Section>

        <Section id="camara" title="3. Uso de la Cámara y de tus Fotos">
          <P>
            Oqupa solicita acceso a la cámara y a tus fotos <strong>únicamente</strong> para que
            puedas fotografiar o elegir las fotos de las propiedades que publicas y tu foto de
            perfil, y para guardar en tu teléfono las imágenes de tu anuncio que decides compartir.
            La cámara no se utiliza en segundo plano ni para ningún otro propósito, y solo subimos
            las fotos que tú eliges.
            Guardamos una copia privada de mayor calidad de las fotos de tu publicación, solo para
            crear videos en Estudio IA cuando el usuario dueño lo requiera. Se elimina cuando borras
            la foto o la publicación.
          </P>
        </Section>

        <Section id="ubicacion" title="4. Uso de la Ubicación">
          <P>
            Oqupa usa tu ubicación para centrar el mapa donde estás y para elegir la ubicación de
            una propiedad que publicas. También cuenta en qué distrito están quienes miran un
            anuncio, para mostrarle al dueño, por ejemplo, que lo miraron personas de Castilla: solo
            si ya diste permiso de ubicación (nunca te lo pedimos para esto), solo si no has
            iniciado sesión, y solo guardamos el distrito, nunca tu ubicación exacta. Al dueño solo
            le mostramos un distrito si lo miraron 3 personas o más. Cuando buscas en el mapa,
            recibimos los puntos de la zona que estás viendo, los convertimos en distritos para
            saber qué zonas se buscan más, y no guardamos esos puntos. Tu ubicación no se rastrea de
            forma continua ni en segundo plano, y no se comparte con otros usuarios ni con
            anunciantes. El servicio de mapas (Mapbox) puede recibir datos de ubicación de tu
            dispositivo mientras ves el mapa, para mostrarlo y mejorar sus mapas (sección 9).
          </P>
          <P>
            La ubicación de una propiedad que publicas es distinta: es un dato del anuncio. Si eliges
            ocultar la dirección exacta, el mapa muestra solo una zona cercana y la dirección exacta
            no se muestra a otros usuarios.
          </P>
        </Section>

        <Section id="notificaciones" title="5. Notificaciones y Correos">
          <P>
            Oqupa utiliza Firebase Cloud Messaging, de Google, para enviarte notificaciones push
            sobre tu cuenta y el Servicio, por ejemplo:
          </P>
          <UL>
            <li>Una propiedad que guardaste bajó de precio.</li>
            <li>Novedades de tus publicaciones (alguien guardó una, un asesor se interesó, un pago).</li>
            <li>Novedades de tu solicitud como asesor inmobiliario o de tus visitas.</li>
          </UL>
          <P>
            Solo te las enviamos si lo permites en tu dispositivo. Para enviarlas, almacenamos un
            identificador del dispositivo asociado a tu cuenta. Puedes desactivarlas en cualquier
            momento desde la configuración de tu dispositivo, sin eliminar tu cuenta. No enviamos
            notificaciones push para animarte a comprar.
          </P>
          <P>
            Los correos de Oqupa salen de direcciones @oqupa.com (por ejemplo,
            equipo@oqupa.com) y los envía por nosotros un proveedor de envío de correos (sección
            9). Los correos de tu cuenta (verificación, pagos, seguridad) son necesarios para el
            Servicio. Los correos a los que te suscribes y los publicitarios que te enviemos
            incluyen un enlace para darte de baja, y los publicitarios llevan la palabra
            &quot;PUBLICIDAD&quot; en el asunto.
          </P>
        </Section>

        <Section id="pagos" title="6. Procesamiento de Pagos">
          <P>
            Oqupa ofrece funciones de pago opcionales (como destacar tus anuncios). El procesamiento
            de pagos se realiza a través de <strong>Stripe, Inc.</strong>
          </P>
          <P>
            <strong>Importante:</strong> Oqupa no recopila ni almacena información de tarjetas de
            crédito, datos bancarios ni credenciales financieras. Toda la información sensible de
            pago se ingresa directamente en formularios proporcionados por Stripe y queda en poder
            de Stripe, no de Oqupa. En nuestros sistemas únicamente guardamos el identificador de la
            transacción, el monto, el método de pago utilizado y el estado. Stripe trata los datos
            de pago también para cumplir sus propias obligaciones legales y prevenir fraudes,
            conforme a la{' '}
            <Ext href="https://stripe.com/privacy">Política de Privacidad de Stripe</Ext>.
          </P>
        </Section>

        {/* 7 — purposes and the basis for each (Ley 29733 arts. 5, 13–14) */}
        <Section id="usos" title="7. Cómo Usamos tu Información">
          <P>Utilizamos la información recopilada para:</P>
          <UL>
            <li>Gestionar y mantener tu cuenta, y verificar tu número de teléfono con el código SMS.</li>
            <li>
              Publicar y mostrar tus anuncios, y preparar los enlaces, imágenes, fichas e informes que
              decides compartir.
            </li>
            <li>
              Facilitar la comunicación entre usuarios interesados en propiedades, mostrar a quien
              atiende un anuncio los interesados que recibió y gestionar visitas.
            </li>
            <li>Procesar pagos por funciones opcionales como destacar un anuncio.</li>
            <li>Enviar notificaciones push y correos relacionados con el Servicio.</li>
            <li>
              Comunicarnos contigo, directamente o a través de cualquier miembro del equipo de
              Oqupa, por los medios de contacto que nos hayas proporcionado (por ejemplo, llamadas,
              WhatsApp, SMS o correo electrónico), para asuntos relacionados con el servicio,
              incluidas consultas, encuestas, investigación y mejoras.
            </li>
            <li>
              Medir cómo se usa Oqupa, darle a cada dueño las cifras de sus anuncios y elaborar
              estadísticas del mercado inmobiliario, como precios por metro cuadrado y tiempos de
              venta por distrito, que nunca identifican a una persona.
            </li>
            <li>Medir si nuestra publicidad funciona (sección 9).</li>
            <li>Mejorar la funcionalidad y experiencia del Servicio.</li>
            <li>
              Detectar y prevenir fraudes, abusos y riesgos de seguridad, y hacer cumplir nuestros
              Términos.
            </li>
            <li>Cumplir obligaciones legales y atender requerimientos de autoridades.</li>
          </UL>

          <H3 id="base-legal">Con qué base los usamos</H3>
          <P>
            Tratamos tus datos (a) porque son necesarios para prestarte el Servicio que pediste,
            conforme a los Términos de Servicio; (b) para cumplir obligaciones legales; y (c) con tu
            consentimiento cuando la ley lo exige, por ejemplo para las cookies de medición del
            sitio web. En la app, la medición de uso (Google Analytics) y, en Android, la medición
            de publicidad (Meta) se basan en nuestro interés en medir y mejorar el Servicio y
            nuestra publicidad; puedes oponerte escribiendo a <Mail />, y restablecer o eliminar el
            identificador publicitario desde los ajustes de tu teléfono. Puedes revocar tu
            consentimiento en cualquier momento (sección 15) sin que
            ello afecte el tratamiento anterior. Publicidad: por correo te la enviamos identificada
            con la palabra &quot;PUBLICIDAD&quot; y con un enlace para darte de baja; por llamada,
            SMS o WhatsApp, solo si lo aceptaste expresamente. Puedes retirar ese permiso cuando
            quieras.
          </P>
        </Section>

        <Section id="seguridad" title="8. Almacenamiento y Seguridad">
          <P>
            Tus datos de cuenta y de anuncios se almacenan en <strong>Cloud Firestore</strong>{' '}
            (Google Cloud, región Brasil
            <code className="ml-1">southamerica-east1</code>). Las imágenes de propiedades y de
            perfil se almacenan en <strong>Cloudflare R2</strong> y se entregan vía la red de
            Cloudflare. Aplicamos medidas de seguridad técnicas, organizativas y legales para
            proteger tus datos contra acceso no autorizado, alteración o destrucción, incluyendo
            cifrado en tránsito (TLS), reglas de seguridad que limitan quién puede leer cada dato y
            el cifrado de las credenciales de servicios conectados como Google Calendar. Ningún
            sistema es completamente seguro; si ocurre un incidente de seguridad que afecte tus
            datos, actuaremos y te informaremos conforme a la ley. La sección 11 detalla en qué
            países se tratan tus datos.
          </P>
        </Section>

        <Section id="terceros" title="9. Servicios de Terceros">
          <P>
            Oqupa utiliza los siguientes proveedores, que tratan datos por cuenta nuestra y solo
            para prestarnos su servicio:
          </P>
          <UL>
            <li>
              <strong>Google (Firebase y Google Cloud):</strong> cuentas e inicio de sesión,
              verificación por SMS, base de datos (Cloud Firestore), funciones de servidor,
              notificaciones push (Firebase Cloud Messaging), informes de errores y de rendimiento
              de la app (Crashlytics y Performance Monitoring) y protección contra abusos
              (reCAPTCHA).{' '}
              <Ext href="https://firebase.google.com/support/privacy">
                Política de privacidad de Firebase
              </Ext>
            </li>
            <li>
              <strong>Cloudflare R2:</strong> almacenamiento de imágenes de propiedades y fotos de
              perfil, y la red que entrega el sitio web.{' '}
              <Ext href="https://www.cloudflare.com/privacypolicy/">
                Política de privacidad de Cloudflare
              </Ext>
            </li>
            <li>
              <strong>Mapbox:</strong> los mapas de la app y del sitio web. Recibe la zona del mapa
              que estás viendo, la dirección IP de tu dispositivo y, en la app, datos de uso y de
              ubicación que su SDK recoge para mostrar y mejorar sus mapas; no recibe tu nombre ni
              tu cuenta. <Ext href="https://www.mapbox.com/legal/privacy">Política de privacidad de Mapbox</Ext>
            </li>
            <li>
              <strong>Google Maps (direcciones):</strong> cuando marcas la ubicación de una
              propiedad, nuestro servidor envía a Google solo las coordenadas de ese punto para
              obtener la dirección.
            </li>
            <li>
              <strong>Stripe, Inc.:</strong> procesamiento de pagos por funciones opcionales
              (destacados). <Ext href="https://stripe.com/privacy">Política de privacidad de Stripe</Ext>
            </li>
            <li>
              <strong>Envío de correos:</strong> Resend, y Google (Gmail) para algunos correos
              mientras completamos el cambio, envían los correos de Oqupa. Reciben tu dirección de
              correo y el contenido del mensaje.
            </li>
            <li>
              <strong>Google Sign-In y Apple Sign-In:</strong> métodos de inicio de sesión
              opcionales. Apple también entrega las notificaciones en iPhone.{' '}
              <Ext href="https://policies.google.com/privacy">Política de privacidad de Google</Ext>
              {' · '}
              <Ext href="https://www.apple.com/legal/privacy/">Política de privacidad de Apple</Ext>
            </li>
            <li>
              <strong>Google Analytics:</strong> medición de uso del sitio y de la app — páginas
              vistas, propiedades consultadas y registros. Recibe eventos sin tu nombre, correo,
              teléfono ni la dirección exacta de una propiedad; desde la app para Android también
              puede recibir el identificador publicitario del teléfono. En el sitio web solo se carga
              si aceptas las cookies de medición (ver «Cookies» más abajo).
            </li>
            <li>
              <strong>Meta (Facebook e Instagram):</strong> usamos las herramientas de medición de
              Meta — el píxel en el sitio web y el SDK de Meta en la app para Android — para saber
              si nuestros anuncios funcionan. Meta recibe que ocurrió una acción — se vio una
              propiedad, se reveló un contacto, se creó una cuenta, se publicó un anuncio — y de qué
              anuncio se trató (su identificador interno y, desde el sitio web, su distrito). Desde
              la app para Android, Meta también recibe el identificador publicitario del teléfono y
              el hecho de que la app se instaló o se abrió; puedes restablecer o eliminar ese
              identificador desde los ajustes de tu teléfono. La app para iPhone no envía nada a
              Meta.{' '}
              <strong>
                No enviamos tu nombre, correo, teléfono ni la dirección exacta de ninguna propiedad
              </strong>
              , y no usamos la función de emparejamiento avanzado de Meta. En el sitio web, el píxel
              de Meta solo se carga si aceptas {metaCookies} (ver «Cookies» más abajo).{' '}
              <Ext href="https://www.facebook.com/privacy/policy">Política de privacidad de Meta</Ext>
            </li>
            <li>
              <strong>WhatsApp, Facebook, Instagram y otras apps a las que compartes:</strong>{' '}
              cuando contactas a alguien por WhatsApp o compartes un anuncio, lo haces en esa app,
              bajo sus propias condiciones; Oqupa no ve tus conversaciones. Para mostrar bien la
              vista previa de un enlace, podemos pedir a Facebook que vuelva a leer la página
              pública del anuncio.
            </li>
            <li>
              <strong>Otros servicios técnicos:</strong> el sitio web consulta un servicio público
              de tipo de cambio y carga una biblioteca para comprimir fotos desde la red jsDelivr;
              ambos pueden ver la dirección IP de tu dispositivo, pero no tus datos de cuenta.
            </li>
          </UL>

          <H3 id="google-calendar">Google Calendar</H3>
          <P>
            Si eres asesor inmobiliario, puedes conectar tu cuenta de Google Calendar para que
            Oqupa consulte tus horarios ocupados al ofrecer horarios de visita y anote en tu
            calendario las visitas que agendas en Oqupa (fecha, hora, la propiedad y el nombre del
            interesado, si lo tenemos). Solo pedimos los permisos necesarios para eso y solo
            después de que los aceptes en la pantalla de Google. Guardamos las credenciales
            cifradas y puedes desconectar el calendario cuando quieras desde Oqupa o desde tu
            cuenta de Google; al desconectarlo o eliminar tu cuenta, borramos las credenciales.
          </P>
          <P>
            Usamos la información de Google Calendar solo para esas funciones. No la vendemos, no la
            usamos para publicidad, no la usamos para entrenar modelos de inteligencia artificial y
            no la compartimos con terceros, salvo para prestar la función, por seguridad o cuando
            la ley lo exija. Nadie de nuestro equipo la lee, salvo con tu permiso, para investigar un
            abuso o problema de seguridad, o cuando la ley lo exija. El uso que Oqupa hace de la
            información recibida de las API de Google, y su transferencia a cualquier otra
            aplicación, cumple la{' '}
            <Ext href="https://developers.google.com/terms/api-services-user-data-policy">
              Política de Datos del Usuario de los Servicios de API de Google
            </Ext>
            , incluidos sus requisitos de Uso Limitado. (Texto requerido por Google: Oqupa&apos;s use and transfer to any other
            app of information received from Google APIs will adhere to the Google API Services
            User Data Policy, including the Limited Use requirements.)
          </P>

          <H3 id="como-llegaste">Cómo supimos que llegaste</H3>
          <P>
            Guardamos en tu navegador o teléfono una nota de cómo llegaste a Oqupa por primera vez —
            por ejemplo &quot;desde un anuncio de Facebook&quot; o &quot;desde una búsqueda en
            Google&quot; — para saber qué canales realmente nos traen personas. Si publicas una
            propiedad, esa nota se guarda junto al aviso. Contiene el nombre de la campaña y la
            fecha; no contiene ningún dato que te identifique. Se borra sola a los 90 días y puedes
            eliminarla en cualquier momento borrando los datos del sitio en tu navegador. Los
            enlaces que se comparten desde Oqupa llevan un código que indica el canal (por ejemplo,
            WhatsApp o el código QR de una ficha), nunca quién lo compartió ni quién lo abre.
          </P>

          <H3 id="cookies">Cookies</H3>
          <P>
            En el sitio web usamos cookies y tecnologías parecidas (datos que se guardan en tu
            navegador) de {choicesOn ? 'tres' : 'dos'} tipos:
          </P>
          <UL>
            <li>
              <strong>Necesarias — siempre activas:</strong> mantienen tu sesión iniciada, recuerdan
              tus Guardados y tu elección sobre cookies, protegen los formularios contra abusos
              (reCAPTCHA), permiten los pagos (Stripe) y evitan contar como visitante a quien envió
              un informe para dueños. Sin ellas el sitio no funciona, por eso no se pueden
              desactivar. También contamos en nuestros propios servidores cuántas veces se muestra y
              se abre cada propiedad; eso funciona igual sea cual sea tu elección y no usa cookies de
              terceros.
            </li>
            {choicesOn ? (
              <>
                <li>
                  <strong>De medición — solo con tu permiso:</strong> Google Analytics, descrito
                  arriba, guarda sus propias cookies para que sepamos cómo se usa Oqupa.
                </li>
                <li>
                  <strong>De anuncios — solo con tu permiso:</strong> el píxel de Meta, descrito
                  arriba, guarda sus propias cookies para que sepamos si nuestros anuncios funcionan.
                </li>
              </>
            ) : (
              <li>
                <strong>De medición — solo con tu permiso:</strong> el píxel de Meta y Google
                Analytics, descritos arriba, guardan sus propias cookies para que sepamos si nuestros
                anuncios funcionan y cómo se usa Oqupa. Solo se cargan si eliges «Aceptar». Mientras no
                elijas, o si eliges «Rechazar», no se cargan ni reciben nada. Los datos que reciben se
                envían a Estados Unidos (ver la sección 11).
              </li>
            )}
          </UL>
          {choicesOn && (
            <P>
              Las de medición y las de anuncios empiezan apagadas. «Aceptar» activa las dos,
              «Rechazar» ninguna, y en «Elegir» activas solo la que quieras. Mientras no elijas, no se
              cargan ni reciben nada, y cada una se carga solo si la activas. Los datos que reciben se
              envían a Estados Unidos (ver la sección 11).
            </P>
          )}
          <P>
            <strong>Cómo cambiar tu elección:</strong> usa el enlace «Cookies» al pie de cualquier
            página, o el botón de abajo.{' '}
            {choicesOn
              ? 'Si apagas un tipo, dejamos de enviarle datos en ese momento y borramos sus cookies de este sitio.'
              : 'Si cambias a «Rechazar», dejamos de enviarles datos en ese momento y borramos sus cookies de este sitio.'}
          </P>
          <Button type="button" onClick={openCookieSettings} className="mt-4 font-sans">
            Cambiar mi elección
          </Button>
        </Section>

        <Section id="compartir" title="10. Con Quién Compartimos tus Datos">
          <P>
            No vendemos ni intercambiamos tu información personal con terceros. La información
            incluida en tus anuncios de propiedades (como fotos, descripción, precio y ubicación, o
            solo una zona si ocultas la dirección) es pública: la ve cualquier persona en Oqupa y en
            los enlaces, imágenes y fichas que se comparten, y pueden encontrarla los buscadores.
          </P>
          <P>
            Tu número de teléfono no aparece en los anuncios públicos. Entre los usuarios, solo lo
            ven quienes tienen cuenta, con el correo confirmado y el teléfono verificado, cuando
            piden el contacto de tu anuncio, y queda registrado quién lo pidió. Si un asesor
            inmobiliario aprobado por Oqupa ofrece su ayuda en tu anuncio, también puede ver tu
            número de WhatsApp, y tú ves su nombre y su teléfono.
          </P>

          <H3 id="interesados-y-visitas">Interesados y visitas</H3>
          <P>
            Cuando pides el contacto de un anuncio o tocas WhatsApp, Oqupa registra para quien
            atiende ese anuncio — su dueño, o el asesor inmobiliario o la inmobiliaria que lo
            representa — que hubo un interesado, cuándo y cómo llegó, sin tu nombre, teléfono ni
            correo. Solo conocerá tu nombre y tu número si se los das tú, por ejemplo al escribirle
            a su WhatsApp, fuera de Oqupa. Oqupa guarda internamente a qué cuenta corresponde cada
            interesado, solo para no contarlo dos veces; quien atiende el anuncio no lo ve. Quien
            recibe tus datos así los usa bajo su propia
            responsabilidad y solo para atenderte sobre esa propiedad. Si quien
            atiende el anuncio conectó Google Calendar, la fecha y hora de tu visita, la propiedad y
            tu nombre se anotan también en su calendario de Google, bajo las condiciones de Google.
          </P>

          <H3 id="informes-para-duenos">Informes para dueños</H3>
          <P>
            Un asesor inmobiliario o un dueño puede crear un enlace con las cifras de un anuncio para
            el dueño de la casa. Quien tenga el enlace puede abrirlo sin cuenta. El informe muestra
            cifras totales del anuncio (veces que se mostró, se abrió y se guardó, y comparaciones
            con la zona), el nombre de pila de quien lo envía y, si corresponde, el nombre de su
            inmobiliaria; nunca el nombre, teléfono, correo ni la dirección del dueño ni de quienes
            vieron el anuncio. Cuando alguien abre un informe, contamos una apertura por dispositivo
            y por día usando un código aleatorio guardado en su navegador, que guardamos solo como
            un código derivado (hash) que no permite saber quién es, y borramos a los 100 días; ese registro no incluye su dirección IP. A quien lo
            envió le avisamos como máximo una vez al día que se abrió, sin decir quién lo abrió.
          </P>

          <H3 id="enlaces-e-imagenes">Enlaces e imágenes que compartes</H3>
          <P>
            Cuando compartes un anuncio, Oqupa prepara un enlace con una imagen de vista previa
            (la primera foto, el precio, el tipo y el distrito; nunca la calle) y, si lo pides,
            imágenes y una ficha con código QR. Lo que publiques en WhatsApp, Instagram, Facebook u
            otras apps queda sujeto a esas apps y a quienes lo reciban.
          </P>

          <H3 id="otros-casos">Equipo, proveedores y otros casos</H3>
          <P>
            El personal autorizado de Oqupa y quienes actúan en nuestro nombre pueden acceder a tu
            información, incluidos tus datos de contacto, cuando sea necesario para operar,
            mantener y mejorar el servicio, brindarte soporte, comunicarse contigo, prevenir fraudes
            o cumplir obligaciones legales.
          </P>
          <P>
            Compartimos información mínima e indispensable con los proveedores indicados en la
            sección 9 únicamente para que el Servicio funcione (por ejemplo, identificadores de pago
            con Stripe, claves de imagen con Cloudflare R2). Estos proveedores actúan como
            encargados del tratamiento y están sujetos a sus propias políticas de privacidad.
          </P>
          <P>
            También podemos revelar información cuando la ley lo exija o una autoridad competente lo
            ordene; para proteger los derechos, la seguridad o los bienes de Oqupa, de los usuarios o
            de terceros, o para investigar fraudes; y, si Oqupa participa en una fusión, venta o
            reorganización, al sucesor, que deberá respetar esta política. Podemos compartir
            estadísticas que no identifican a nadie.
          </P>
          <P>
            Si un asesor conecta su propio asistente de IA (ChatGPT o Claude), ese asistente puede
            leer el último mensaje del chat de un comprador que espera respuesta, sin números de
            teléfono, solo para preparar un borrador que ella revisa. Oqupa nunca le permite enviar
            mensajes.
          </P>
        </Section>

        {/* 11 — cross-border flow (DS 016-2024-JUS art. 6.1 item 7,
            arts. 18–20). Locations checked against code and live config. */}
        <Section id="transferencias" title="11. Transferencia Internacional (Flujo Transfronterizo)">
          <P>
            Oqupa no guarda tus datos en servidores ubicados en el Perú. Para que el servicio
            funcione, tus datos personales se envían y se tratan en otros países (flujo
            transfronterizo de datos personales):
          </P>
          <UL>
            <li>
              <strong>Brasil (São Paulo):</strong> la base de datos principal (Cloud Firestore de
              Google Cloud, región <code>southamerica-east1</code>), donde están tu cuenta, tus
              anuncios, los interesados, las visitas, los informes y los registros de tus pagos, y
              la mayoría de nuestras funciones de servidor, incluido el envío de correos y la
              preparación de las imágenes de vista previa.
            </li>
            <li>
              <strong>Estados Unidos y otros países donde operan estos proveedores:</strong>
              <ul className="mt-2 list-[circle] space-y-2 pl-6">
                <li>
                  <strong>Google:</strong> inicio de sesión y verificación por SMS (Firebase
                  Authentication), notificaciones push (Firebase Cloud Messaging), medición de uso
                  (Google Analytics), informes de errores y rendimiento de la app (Crashlytics y
                  Performance Monitoring), reCAPTCHA, envío de algunos correos (Gmail), Google
                  Calendar si lo conectas, y obtención de direcciones (Google Maps).
                </li>
                <li>
                  <strong>Google Cloud, región Estados Unidos</strong> (<code>us-central1</code>):
                  algunas fotos de propiedades antiguas guardadas en Firebase Storage, y el
                  procesamiento de las solicitudes para ser asesor inmobiliario, que se envían por
                  correo a nuestro equipo.
                </li>
                <li>
                  <strong>Resend:</strong> envío de correos.
                </li>
                <li>
                  <strong>Cloudflare:</strong> almacenamiento y entrega de las fotos (Cloudflare R2)
                  y la red que sirve el sitio web.
                </li>
                <li>
                  <strong>Stripe:</strong> procesamiento de pagos.
                </li>
                <li>
                  <strong>Meta:</strong> medición de anuncios, sin tu nombre, correo ni teléfono; en
                  el sitio web, solo si aceptas {metaCookies}.
                </li>
                <li>
                  <strong>Mapbox:</strong> mapas.
                </li>
                <li>
                  <strong>Apple:</strong> si inicias sesión con Apple, y para entregar
                  notificaciones en iPhone.
                </li>
                <li>
                  <strong>Otros:</strong> jsDelivr y el servicio de tipo de cambio (solo la
                  dirección IP), y Facebook cuando le pedimos leer la página pública de un anuncio
                  para su vista previa.
                </li>
              </ul>
            </li>
          </UL>
          <P>Para proteger tus datos fuera del Perú aplicamos estas garantías:</P>
          <UL>
            <li>
              Cada proveedor trata los datos según los términos de protección de datos que forman
              parte de sus condiciones de servicio, y solo para prestarnos su servicio.
            </li>
            <li>
              Todo el tráfico entre tu dispositivo, nuestros servidores y los proveedores viaja
              cifrado (HTTPS/TLS).
            </li>
            <li>
              Enviamos a cada proveedor solo lo necesario para su función. Stripe recibe el monto y
              un identificador interno de tu cuenta; lo que escribes en el formulario de pago lo
              recibe Stripe directamente, nunca Oqupa. Google Analytics y
              Meta no reciben tu nombre, correo, teléfono ni la dirección exacta de una propiedad.
            </li>
            <li>No guardamos datos de tarjetas: los ingresas directamente en el formulario de Stripe.</li>
            <li>Las reglas de seguridad de nuestra base de datos limitan quién puede leer cada dato.</li>
          </UL>
        </Section>

        {/* 12 — deletion. What Oqupa keeps of a removed listing is ADR-081 and
            its addendum (Jerson, 2026-12-11): the house, never the person. */}
        <Section id="eliminacion" title="12. Eliminación de Cuenta y Datos">
          <P>Tienes dos formas de eliminar tu cuenta y tus datos personales:</P>
          <UL>
            <li>
              <strong>Desde la aplicación o el sitio web:</strong> ingresa a tu perfil y selecciona
              la opción <strong>&quot;Eliminar cuenta&quot;</strong>. La eliminación se realiza de
              forma inmediata y borra tus datos personales (salvo la constancia y los registros
              descritos en la sección 13), tu foto de perfil, los informes para dueños de tu cuenta
              personal y tus identificadores de notificación, y separa de ti las propiedades que
              publicaste.
            </li>
            <li>
              <strong>Por correo electrónico:</strong> envía un correo a <Mail /> con el asunto{' '}
              <strong>&quot;Eliminar mi cuenta&quot;</strong>. Procesaremos tu solicitud dentro de
              los plazos de la ley (sección 15).
            </li>
          </UL>

          <H3 id="quitar-una-publicacion">Quitar una publicación</H3>
          <P>
            Cuando quitas una publicación, deja de verse en Oqupa y pasa a tu Papelera durante 30
            días, donde puedes restaurarla. Pasados los 30 días, o al eliminar tu cuenta, borramos
            tus datos personales de esa publicación — tu nombre, teléfono, correo y el vínculo con tu
            cuenta — y se borra la dirección exacta que hayas ocultado.
          </P>
          <P>
            <strong>Lo que Oqupa conserva de la propiedad.</strong> Para mantener un historial de
            las propiedades y estadísticas del mercado, conservamos los datos de la propiedad, sin
            tu nombre, teléfono, correo ni cuenta: su ubicación y características, sus fotos, su historial
            de precios, la oferta (venta o alquiler, precio y fechas), la descripción sin teléfonos
            ni correos, cómo terminó (vendida, alquilada o retirada) y los días que estuvo
            publicada, los totales de vistas, guardados y contactos (nunca quién), la inmobiliaria
            que la ofreció y las respuestas de la encuesta de cierre, sin nombres. No conservamos tu
            nombre, teléfono, correo ni cuenta, ni la identidad de los interesados, ni mensajes. Si
            algo de lo que conservamos te identifica — por ejemplo, tu cara o tu nombre en una foto
            — escríbenos a <Mail /> y lo eliminaremos. Si consideras que la dirección o las fotos
            conservadas permiten identificarte, puedes pedir su supresión u oposición, y la
            atenderemos conforme a la ley.
          </P>
          <P>
            Algunos registros se conservan por períodos limitados cuando la ley lo exige o para
            atender reclamos (por ejemplo, los registros de pagos). La sección 13 explica qué se
            conserva y por cuánto tiempo.
          </P>
        </Section>

        {/* 13 — retention (DS 016-2024-JUS art. 6.1 item 9). Periods are the
            TTLs and cleanup jobs that exist; records with no TTL say so
            instead of inventing a period. */}
        <Section id="conservacion" title="13. Plazo de Conservación">
          <UL>
            <li>
              <strong>Tu cuenta y tu perfil:</strong> mientras tu cuenta exista.
            </li>
            <li>
              <strong>Cuentas sin terminar:</strong> las cuentas creadas con correo que nunca
              confirmaron el correo y no tienen anuncios se eliminan automáticamente a los 30 días.
            </li>
            <li>
              <strong>Publicaciones en la Papelera:</strong> 30 días; después se borran tus datos
              personales y se conservan solo los datos de la propiedad (sección 12).
            </li>
            <li>
              <strong>Anuncios que ya viste:</strong> 45 días.
            </li>
            <li>
              <strong>Registro de vistas de anuncios y de quién pidió cada contacto:</strong> 365
              días.
            </li>
            <li>
              <strong>Nota de cómo llegaste a Oqupa</strong> (en tu navegador o teléfono): 90 días.
              Si se guardó en tu cuenta al registrarte, se conserva mientras tu cuenta exista.
            </li>
            <li>
              <strong>Informes para dueños:</strong> el enlace funciona 90 días; el registro del
              informe se conserva mientras exista la cuenta personal que lo creó, o mientras exista
              la inmobiliaria si se creó en su nombre. Los registros de aperturas se borran a los
              100 días.
            </li>
            <li>
              <strong>Conexión con Google Calendar:</strong> hasta que la desconectes o elimines tu
              cuenta.
            </li>
            <li>
              <strong>Registros técnicos de los servidores:</strong> los conserva Google Cloud por
              un período limitado, para seguridad y para resolver errores.
            </li>
            <li>
              <strong>Interesados y visitas:</strong> mientras exista la publicación y la cuenta de
              quien la atiende, para que pueda darle seguimiento; si una de ellas se elimina, o si
              eliminas tu cuenta, se borran o se separan de tus datos personales.
            </li>
            <li>
              <strong>Registros de pagos:</strong> se conservan como registro contable y de
              auditoría durante el plazo que exijan las normas contables y tributarias aplicables,
              también después de eliminar tu cuenta.
            </li>
          </UL>
          <P>
            Cuando eliminas tu cuenta guardamos una constancia de la eliminación con tu nombre,
            correo, teléfono y una copia de tu perfil, para acreditar que atendimos tu solicitud,
            atender reclamos y prevenir fraudes. La constancia se borra automáticamente 2 años
            después de eliminada tu cuenta, y cada correo que te enviamos se borra automáticamente 2
            años después de enviado. También quedan tu solicitud para ser asesor inmobiliario si la
            hiciste, las respuestas a encuestas, los reportes que enviaste, los interesados y las
            visitas registrados en anuncios de otras personas, y los datos de las propiedades que
            publicaste, sin tus datos personales. Hoy estos otros registros no tienen un plazo fijo
            de borrado: los conservamos mientras sirvan a la finalidad para la que se recogieron y
            puedes pedir su supresión en cualquier momento escribiendo a <Mail />.
          </P>
        </Section>

        {/* 14 — automated decisions and profiling (DS 016-2024-JUS art. 6.1
            item 8, art. 87) */}
        <Section id="automatizadas" title="14. Decisiones Automatizadas">
          <P>
            Oqupa no toma decisiones automatizadas que produzcan efectos jurídicos sobre ti ni que
            te afecten de manera significativa. Estos son los procesos automáticos que existen:
          </P>
          <UL>
            <li>
              Cada noche agrupamos a los usuarios con cuenta según lo que hacen en Oqupa (por
              ejemplo, si publican, si buscan para comprar o alquilar, y su distrito) para medir
              cómo se usa el servicio. Estos grupos no se usan para negarte nada ni para
              mostrarte publicidad.
            </li>
            <li>
              Hay un límite automático de cuántos contactos de anunciantes puedes ver por día, para
              proteger sus números de teléfono.
            </li>
            <li>Las cuentas sin terminar se eliminan automáticamente a los 30 días (sección 13).</li>
            <li>
              Google reCAPTCHA evalúa automáticamente el riesgo de abuso en algunas acciones del
              sitio web y en la verificación por teléfono.
            </li>
            <li>Los anuncios destacados aparecen antes que los demás.</li>
            <li>
              Los interesados de un anuncio se asignan automáticamente a quien lo atiende, y los
              horarios de visita que se ofrecen salen de la agenda de esa persona.
            </li>
          </UL>
          <P>
            La aprobación como asesor inmobiliario la decide una persona de nuestro equipo, no un
            sistema automático. Si crees que alguno de estos procesos te afectó, escríbenos a{' '}
            <Mail /> y una persona lo revisará.
          </P>
        </Section>

        <Section id="derechos" title="15. Tus Derechos (Ley 29733 - Perú)">
          <P>
            En cumplimiento de la <strong>Ley N° 29733</strong> de Protección de Datos Personales del
            Perú y su Reglamento, como titular de los datos tienes los siguientes derechos:
          </P>
          <UL>
            <li>
              <strong>Acceso:</strong> conocer qué datos personales tuyos tratamos.
            </li>
            <li>
              <strong>Rectificación:</strong> solicitar la corrección de datos inexactos.
            </li>
            <li>
              <strong>Cancelación / supresión:</strong> solicitar la eliminación de tus datos cuando
              dejen de ser necesarios o hayas retirado tu consentimiento.
            </li>
            <li>
              <strong>Oposición:</strong> oponerte al tratamiento de tus datos en supuestos
              previstos por la ley.
            </li>
            <li>
              <strong>Actualización e inclusión:</strong> pedir que se actualicen tus datos o se
              agreguen los que falten.
            </li>
            <li>
              <strong>Impedir el suministro:</strong> oponerte a que tus datos se entreguen a
              terceros cuando no sea necesario para el Servicio o no lo exija la ley.
            </li>
            <li>
              <strong>Información:</strong> saber para qué usamos tus datos, a quién se envían y por
              cuánto tiempo se conservan.
            </li>
            <li>
              <strong>Portabilidad:</strong> recibir los datos que nos diste en un formato
              estructurado y de uso común, para llevarlos a otro servicio.
            </li>
            <li>
              <strong>Tratamiento objetivo:</strong> no ser objeto de decisiones basadas solo en un
              tratamiento automatizado que te afecten de manera significativa (sección 14).
            </li>
            <li>
              <strong>Revocar tu consentimiento:</strong> en cualquier momento, sin dar
              explicaciones. Revocarlo no afecta lo que hicimos antes con tus datos.
            </li>
            <li>
              <strong>Tutela e indemnización:</strong> acudir a la Autoridad y pedir una
              indemnización cuando corresponda conforme a ley.
            </li>
          </UL>

          {/* DS 016-2024-JUS art. 6.1 item 10; arts. 63–65 (request and
              identity), 69 (response times), 88–89 and the Fourth Final
              Complementary Provision (complaint to the ANPD) */}
          <H3 id="ejercer-derechos">Cómo ejercer tus derechos</H3>
          <P>
            Escríbenos a <Mail />, el correo que atiende nuestro representante en el Perú. Es
            gratuito. Indica tu nombre completo, qué derecho quieres ejercer y un correo o dirección
            para responderte. Si escribes desde el correo de tu cuenta de Oqupa, eso basta para
            identificarte; si no, podemos pedirte una copia de tu documento de identidad. Muchos
            datos también puedes verlos, corregirlos o borrarlos tú mismo desde tu perfil y Mis
            propiedades.
          </P>
          <P>
            Te responderemos dentro de los plazos del Reglamento de la Ley N° 29733, contados desde
            el día siguiente a tu solicitud: 8 días para el derecho de información, 20 días para el
            derecho de acceso y 10 días para rectificación, cancelación u oposición.
          </P>
          <P>
            Si no te respondemos a tiempo o la respuesta no te satisface, puedes presentar una
            reclamación ante la{' '}
            <strong>
              Autoridad Nacional de Protección de Datos Personales (Ministerio de Justicia y
              Derechos Humanos del Perú)
            </strong>
            , también a través de su plataforma digital &quot;Yo cuido mis datos personales&quot;.
            Guarda una copia de tu solicitud y de nuestra respuesta: la Autoridad las pide para
            tramitar la reclamación.
          </P>
        </Section>

        <Section id="menores" title="16. Privacidad de los Niños">
          <P>
            Oqupa no está dirigida a menores de 18 años. No recopilamos intencionalmente información
            de menores de edad. Si descubrimos que hemos recopilado información de un menor de 18
            años, tomaremos medidas para eliminar dicha información de nuestros sistemas.
          </P>
        </Section>

        <Section id="cambios" title="17. Cambios a esta Política">
          <P>
            Podemos actualizar esta Política de privacidad, por ejemplo cuando agregamos funciones o
            cambia la ley. Publicaremos la versión actualizada con su fecha. Si un cambio es
            importante, te avisaremos por el Servicio o por correo antes de que se aplique, y si un
            nuevo uso de tus datos requiere tu consentimiento, te lo pediremos.
          </P>
        </Section>

        <Section id="contacto" title="18. Contáctanos">
          <P>
            Si tienes preguntas o inquietudes sobre esta Política de privacidad, puedes contactarnos
            en <Mail />.
          </P>
          <P>
            <strong>Oqupa LLC</strong>
            <br />
            4915 NE 57th Court, Vancouver, WA 98661, Estados Unidos
          </P>

          <H3 id="representante">Representante en el Perú</H3>
          <P>
            Conforme al artículo VII del Reglamento de la Ley N° 29733, Oqupa LLC designa como su
            representante para el territorio peruano a <strong>Jerson Jaramillo Garcia</strong>,
            quien actúa en nombre de Oqupa LLC. El representante es el punto de contacto con la{' '}
            <strong>Autoridad Nacional de Protección de Datos Personales</strong> y atiende las
            solicitudes de los titulares de datos personales — incluido el ejercicio de los derechos
            de acceso, rectificación, cancelación y oposición (derechos ARCO) — así como cualquier
            reclamación, denuncia o comunicación relacionada con el tratamiento de tus datos.
          </P>
          <P>
            Correo para comunicaciones y contacto con el representante: <Mail />.
          </P>
        </Section>
    </LegalLayout>
  )
}
