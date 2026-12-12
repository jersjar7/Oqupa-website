import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useScrollToHash } from '@/hooks/useScrollToHash'
import { termsLastUpdated } from '@/lib/legalLastUpdated'

// Rewritten 2026-11-28 on the pattern of large marketplaces (ADR-064), and
// again 2026-12-12 (build plan F-11): a lawyer-role agent protecting Oqupa,
// modelled on US companies doing business abroad (Airbnb, Zillow, Uber, Meta,
// Google), adds the owner/agent tools — interested buyers and visits, owner
// reports, share links and images, Google Calendar, the Papelera and what Oqupa
// keeps of a removed house (ADR-081) — plus a complaints channel, the App Store
// terms and a split between consumers (Peruvian law and INDECOPI always
// available) and business users (Utah). Every fact stays true: publishing is
// free (ADR-052); full refund within 24 hours of the boost starting, 48 kept for
// purchases made while 48 was shown, the boost belongs to its listing (ADR-049,
// ADR-080); Oqupa is a neutral catálogo (ADR-022); listings do not lapse
// (ADR-014). Peruvian consumers' mandatory rights are preserved in every
// limiting clause. Record and review rounds: Oqupa-Platform
// docs/legal/2026-12-12-privacy-and-terms.md.

const LINK = 'text-primary hover:text-primary-hover hover:underline'

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section>
      <h2 id={id} className="scroll-mt-28 font-serif text-sm font-normal text-text-primary">
        {title}
      </h2>
      {children}
    </section>
  )
}

function P({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-text-secondary leading-relaxed">{children}</p>
}

function UL({ children }: { children: ReactNode }) {
  return (
    <ul className="mt-3 list-disc space-y-2 pl-6 text-text-secondary leading-relaxed">{children}</ul>
  )
}

function Mail() {
  return (
    <a href="mailto:admin@oqupa.com" className={LINK}>
      admin@oqupa.com
    </a>
  )
}

function Privacy({ children = 'Política de privacidad' }: { children?: ReactNode }) {
  return (
    <Link to="/privacy" className={LINK}>
      {children}
    </Link>
  )
}

const CONTENTS: Array<[string, string]> = [
  ['aceptacion', 'Aceptación de los Términos'],
  ['que-es-oqupa', 'Qué es Oqupa'],
  ['cuentas', 'Cuentas'],
  ['contenido', 'Tu contenido'],
  ['normas', 'Normas de uso'],
  ['moderacion', 'Moderación y medidas'],
  ['comunicaciones', 'Comunicaciones'],
  ['pagos', 'Funciones de pago'],
  ['reembolsos', 'Reembolsos'],
  ['agentes', 'Programa de Agentes Inmobiliarios'],
  ['interesados', 'Interesados, visitas e informes para dueños'],
  ['compartir', 'Compartir anuncios'],
  ['papelera', 'Quitar publicaciones y Papelera'],
  ['terceros', 'Servicios de terceros'],
  ['propiedad-intelectual', 'Propiedad intelectual'],
  ['garantias', 'Exclusión de garantías'],
  ['responsabilidad', 'Limitación de responsabilidad'],
  ['indemnidad', 'Indemnidad'],
  ['terminacion', 'Terminación'],
  ['tiendas', 'Tiendas de aplicaciones'],
  ['reclamos', 'Reclamos'],
  ['ley', 'Ley aplicable y controversias'],
  ['cambios', 'Cambios a estos Términos'],
  ['generales', 'Disposiciones generales'],
  ['contacto', 'Contacto'],
  ['creditos', 'Créditos de datos'],
]

export default function TermsPage() {
  // Sets the title, the description and — the part that matters for search —
  // a canonical link. Every route serves the same index.html, so without one
  // Google sees this page and the homepage as the same document.
  useDocumentMeta({
    title: 'Términos de Servicio - Oqupa',
    description: 'Condiciones de uso de Oqupa, el catálogo de propiedades de Piura.',
    url: 'https://oqupa.com/terms',
  })

  // Each section has an anchor (/terms#reembolsos, …).
  useScrollToHash()

  return (
    <div className="mx-auto max-w-3xl px-4 pt-32 pb-16 sm:px-6 lg:px-8">
      <h1 className="font-serif text-[28px] font-normal text-text-primary">
        Términos de Servicio
      </h1>
      <p className="mt-2 font-serif italic font-light text-sm text-text-secondary">
        Última actualización: {termsLastUpdated}
      </p>

      <div className="mt-8 space-y-6 font-serif text-xs font-light">
        <nav aria-label="Contenido">
          <ol className="list-decimal space-y-1 pl-6 text-text-secondary">
            {CONTENTS.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className={LINK}>
                  {label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <Section id="aceptacion" title="1. Aceptación de los Términos">
          <P>
            Estos Términos de Servicio (los &quot;Términos&quot;) son un contrato entre tú y{' '}
            <strong>Oqupa LLC</strong>, una sociedad de responsabilidad limitada registrada en Utah,
            Estados Unidos (número de registro 14625444-0160) (&quot;Oqupa&quot;,
            &quot;nosotros&quot;), y regulan el uso de la aplicación, el sitio web oqupa.com y los
            demás servicios de Oqupa (en conjunto, el &quot;Servicio&quot;). Al registrarte o usar
            el Servicio, aceptas estos Términos. Si no estás de acuerdo, no uses el Servicio.
            Nuestra <Privacy /> explica cómo tratamos tus datos personales.
          </P>
          <P>
            Si usas el Servicio en nombre de una empresa, como una inmobiliaria, declaras que puedes
            obligarla, y estos Términos la obligan también a ella.
          </P>
        </Section>

        <Section id="que-es-oqupa" title="2. Qué es Oqupa">
          <P>
            Oqupa es una plataforma tecnológica que permite publicar y buscar anuncios de propiedades
            inmobiliarias en el Perú, poner en contacto a quienes los publican con quienes los buscan,
            y ofrece herramientas para que dueños y agentes inmobiliarios compartan sus anuncios y
            sigan sus resultados.
          </P>
          <P>
            Oqupa no es corredor, agente inmobiliario, propietario, arrendador, vendedor ni comprador,
            y no es parte de ningún acuerdo, operación, visita o pago entre usuarios. No
            inspeccionamos las propiedades ni verificamos la titularidad, la identidad, la solvencia
            ni las intenciones de los usuarios, y no garantizamos la existencia, el estado, la
            legalidad, el precio ni la disponibilidad de ninguna propiedad. Cualquier acuerdo que
            celebres con otro usuario es exclusivamente entre ustedes, y eres el único responsable de
            tus decisiones. Respondemos por el Servicio que nosotros prestamos, conforme a la ley.
          </P>
          <P>
            Las verificaciones que realizamos (por ejemplo, de correo electrónico o de número de
            teléfono) no confirman la identidad de una persona ni la veracidad de sus anuncios. Las
            ubicaciones, medidas, precios, fotos, estadísticas y demás datos que se muestran pueden
            ser aproximados o provenir de los usuarios. Te recomendamos verificar por tu cuenta toda
            la información y la propiedad antes de entregar dinero o firmar cualquier documento, y
            tomar precauciones al asistir a una visita. Ninguna información del Servicio, incluidos
            precios comparables, estadísticas, informes o notas sobre un anuncio, constituye una
            tasación ni una opinión profesional legal, financiera o inmobiliaria.
          </P>
        </Section>

        <Section id="cuentas" title="3. Cuentas">
          <P>
            Debes tener al menos 18 años y capacidad legal para contratar. Al crear una cuenta, te
            comprometes a proporcionar información veraz y mantenerla actualizada, a verificar tu
            número de teléfono cuando te lo pidamos y a mantener la confidencialidad de tus
            credenciales. Eres responsable de la actividad que ocurra en tu cuenta. Si crees que
            alguien la usó sin tu autorización, escríbenos a <Mail />.
          </P>
          <P>
            Podemos pedirte información o verificaciones adicionales, y negar, limitar o condicionar
            el acceso a una cuenta o a una función cuando sea necesario por seguridad, para prevenir
            fraudes o abusos, o para cumplir la ley o estos Términos.
          </P>
        </Section>

        <Section id="contenido" title="4. Tu contenido">
          <P>
            Tú eres responsable del contenido que publicas o envías en Oqupa, incluidos anuncios,
            fotos, descripciones, precios y mensajes (tu &quot;Contenido&quot;). Declaras que eres el
            dueño de la propiedad o que tienes autorización para anunciarla, que tienes los derechos
            sobre las fotos y textos que publicas, que las personas que aparecen en ellos lo
            autorizaron, y que tu Contenido es veraz y cumple la ley.
          </P>
          <P>
            Conservas la titularidad de tu Contenido. Al publicarlo, otorgas a Oqupa una licencia no
            exclusiva, mundial, gratuita, transferible y sublicenciable para usar, reproducir, adaptar,
            modificar (por ejemplo, recortar, reordenar o mejorar fotos, o agregarles el precio, el
            logotipo de Oqupa o un código QR), traducir, distribuir, exhibir y promocionar tu
            Contenido, en Oqupa y fuera de ella (incluidos sitios web, redes sociales y publicidad),
            en cualquier medio y formato. Esta licencia no incluye tus datos personales, como tu
            número de teléfono o tu correo, que tratamos solo según nuestra Política de privacidad.
          </P>
          <P>
            La licencia dura mientras el Contenido esté en Oqupa y el tiempo razonable que sea
            necesario después de que lo retires (por ejemplo, para copias de seguridad o piezas
            publicitarias ya difundidas), con una excepción que aceptas expresamente: los datos y las
            fotos de la propiedad que Oqupa conserva después de que quitas una publicación o eliminas
            tu cuenta (sección 13) quedan cubiertos por esta licencia de forma permanente, solo para
            mantener el historial de la propiedad, elaborar estadísticas del mercado y operar y
            mejorar el Servicio, y nunca junto con tu nombre, teléfono, correo o cuenta.
          </P>
          <P>
            Podemos decidir cómo y dónde se muestra el Contenido, incluido su orden, formato y
            visibilidad. Si nos envías comentarios o sugerencias, podemos usarlos libremente y sin
            ninguna obligación contigo.
          </P>
        </Section>

        <Section id="normas" title="5. Normas de uso">
          <P>Al usar Oqupa, te comprometes a no:</P>
          <UL>
            <li>Publicar anuncios falsos, engañosos, duplicados o de propiedades que no están disponibles.</li>
            <li>Suplantar a otra persona o entidad, o tergiversar tu relación con ella.</li>
            <li>Acosar, amenazar, discriminar o intimidar a otros usuarios.</li>
            <li>
              Publicar anuncios o mensajes que excluyan o discriminen a personas por su origen,
              nacionalidad, raza, sexo, religión, discapacidad u otra condición.
            </li>
            <li>Publicar datos personales de terceros sin su autorización.</li>
            <li>
              Crear más de una cuenta, o usar la de otra persona, para eludir límites, medidas o
              restricciones.
            </li>
            <li>Publicar contenido ofensivo, difamatorio, ilegal o que infrinja derechos de terceros.</li>
            <li>Usar el Servicio para actividades ilegales, fraudes o estafas.</li>
            <li>
              Usar los datos de contacto de otros usuarios para fines distintos a la propiedad por la
              que los obtuviste, o enviar mensajes masivos o no solicitados.
            </li>
            <li>
              Alterar los informes, las cifras, las imágenes o las fichas que genera Oqupa, o
              presentarlos de forma engañosa.
            </li>
            <li>
              Extraer datos de forma automatizada o usar robots, programas o agentes de inteligencia
              artificial para acceder al Servicio, salvo los buscadores que autoricemos.
            </li>
            <li>
              Eludir o intentar eludir nuestras medidas de seguridad, límites de uso o restricciones,
              o intentar acceder sin autorización a los sistemas de Oqupa.
            </li>
            <li>Copiar, modificar, descompilar o aplicar ingeniería inversa al Servicio.</li>
            <li>Interferir con el funcionamiento del Servicio o con su uso por otras personas.</li>
          </UL>
        </Section>

        <Section id="moderacion" title="6. Moderación y medidas">
          <P>
            Podemos, sin estar obligados a ello, revisar, ocultar, limitar o eliminar cualquier
            Contenido, y editarlo solo para corregir su formato o retirar datos de contacto o
            contenido prohibido; limitar el uso de funciones (por ejemplo, cuántos contactos puedes
            ver); y suspender o cerrar cuentas cuando incumplan estos Términos o la ley, o cuando
            exista un riesgo para otras personas o para la seguridad del Servicio. Salvo urgencia,
            o que la ley o una investigación lo impidan, te avisaremos antes con el motivo. Si
            cerramos tu cuenta sin que hayas incumplido estos Términos, te devolveremos la parte no
            usada de lo que pagaste. Si crees que nos equivocamos, escríbenos a <Mail /> y una
            persona revisará la decisión.
          </P>
          <P>
            Puedes reportar anuncios desde el Servicio, o cualquier otro problema desde Ayuda. No
            revisamos los anuncios antes de que se publiquen ni estamos obligados a vigilar el
            Contenido.
          </P>
        </Section>

        <Section id="comunicaciones" title="7. Comunicaciones">
          <P>
            Oqupa, directamente o a través de cualquier miembro de su equipo, puede contactarte por
            los medios que nos hayas proporcionado (por ejemplo, llamadas, WhatsApp, SMS, correo
            electrónico o notificaciones) sobre tu cuenta, tus anuncios, tus pagos y el
            funcionamiento del Servicio, incluidas consultas y encuestas sobre tu experiencia. La
            publicidad es distinta: por correo te la enviamos con la palabra &quot;PUBLICIDAD&quot;
            y un enlace para darte de baja, y por llamada, SMS o WhatsApp solo si lo aceptaste
            expresamente.
          </P>
        </Section>

        <Section id="pagos" title="8. Funciones de pago">
          <P>
            Publicar y buscar anuncios en Oqupa es <strong>gratuito</strong>. Oqupa ofrece funciones
            de pago opcionales, como los <strong>destacados</strong>, que dan a un anuncio un lugar
            preferente en el Servicio durante el período contratado. El precio total, con los
            impuestos que correspondan, y las condiciones se muestran antes de confirmar la compra.
            Un destacado no garantiza contactos, visitas, ventas, alquileres ni ningún otro
            resultado.
          </P>
          <P>
            Los pagos se procesan a través de <strong>Stripe, Inc.</strong> Al completar un pago,
            autorizas el cargo correspondiente a tu método de pago. Oqupa no almacena información de
            tarjetas: esa información la procesa y custodia Stripe. Podemos modificar precios y
            funciones de pago, o crear otras nuevas; los cambios no afectan a las compras ya
            realizadas. Si alguna función de pago se ofrece como suscripción, antes de contratarla
            te mostraremos su precio, su periodicidad y cómo cancelarla, y podrás cancelarla por el
            mismo medio por el que la contrataste.
          </P>
        </Section>

        <Section id="reembolsos" title="9. Reembolsos">
          <P>
            Un destacado pertenece solo a la publicación para la que lo compraste: no se puede pasar
            a otra. Si la desactivas, los días que no usaste se guardan y continúan cuando la vuelvas
            a activar. Si eliminas una publicación destacada, no corresponde reembolso, salvo que
            lo solicites dentro del plazo indicado abajo. Si quitas una publicación destacada, el
            destacado termina en ese momento y no vuelve aunque la restaures desde la Papelera; si
            quieres conservar los días, desactívala en lugar de quitarla.
          </P>
          <P>
            Puedes solicitar el <strong>reembolso completo</strong> de un destacado dentro de las{' '}
            <strong>primeras 24 horas</strong> desde que empieza, desde tu historial de pagos en la
            aplicación o en el sitio web. Las compras hechas cuando la aplicación indicaba un plazo
            de 48 horas conservan ese plazo de 48 horas. Pasado el plazo, los pagos no son
            reembolsables, salvo que la ley aplicable disponga otra cosa o que el destacado no se
            haya prestado por una falla nuestra. Los reembolsos se acreditan al método de pago
            original; el plazo de acreditación depende del emisor. Un destacado reembolsado deja de
            estar activo. Podemos negar reembolsos cuando detectemos un uso abusivo, por ejemplo compras
            y reembolsos repetidos para obtener el destacado sin pagarlo; en ese caso te
            explicaremos el motivo por escrito y podrás pedir que una persona lo revise escribiendo a{' '}
            <Mail />. Si cerramos tu
            cuenta por incumplir estos Términos, o si la eliminas, no corresponde reembolso fuera del
            plazo anterior, salvo que la ley disponga otra cosa.
          </P>
        </Section>

        <Section id="agentes" title="10. Programa de Agentes Inmobiliarios">
          <P>
            Los usuarios pueden solicitar unirse al Programa de Agentes Inmobiliarios. Oqupa puede
            aprobar, rechazar, condicionar o revocar el acceso al programa a su criterio. Los agentes
            son profesionales independientes: no son empleados, representantes ni socios de Oqupa, y
            Oqupa no supervisa ni garantiza sus servicios. La aprobación de un agente no implica que
            Oqupa haya verificado su identidad, su experiencia, su inscripción o su idoneidad, ni que
            recomiende sus servicios. Los agentes se comprometen a tratar a los usuarios con
            profesionalismo y honestidad, a usar los datos de contacto solo para atender la
            oportunidad correspondiente y a cumplir la legislación aplicable a la actividad
            inmobiliaria, incluida la inscripción en el Registro del Agente Inmobiliario cuando
            corresponda.
          </P>
        </Section>

        <Section id="interesados" title="11. Interesados, visitas e informes para dueños">
          <P>
            Quien atiende un anuncio es su dueño, o el agente inmobiliario o la inmobiliaria que lo
            representa. Si atiendes un anuncio y usas las funciones de Oqupa para seguir a los
            interesados o agendar visitas:
          </P>
          <UL>
            <li>
              Usas los datos de los interesados solo para atenderlos sobre esa propiedad, y eres
              responsable de ese uso conforme a la Ley N° 29733 de Protección de Datos Personales y
              a estos Términos. Oqupa es responsable de guardar esos datos en sus sistemas; tú lo
              eres del uso que hagas de ellos fuera de las funciones de Oqupa.
            </li>
            <li>
              Solo registras en Oqupa datos de interesados que ellos te dieron, y les informas que se
              guardan en Oqupa y, si conectaste Google Calendar, en tu calendario.
            </li>
            <li>
              Las visitas las organizas y realizas tú, no Oqupa. Oqupa no asiste a las visitas ni
              responde por lo que ocurra en ellas.
            </li>
            <li>
              Los recordatorios de visita te los da la app para que tú escribas al interesado; Oqupa
              no se compromete a avisarle.
            </li>
          </UL>
          <P>
            Los informes para dueños muestran cifras de un anuncio que pueden ser aproximadas o
            incompletas y no constituyen una tasación. Quien crea un informe decide a quién envía el
            enlace y es responsable de compartirlo solo con el dueño de la casa o con quien él
            autorice; cualquier persona que tenga el enlace puede abrirlo. Un informe deja de estar
            disponible a los 90 días, o antes si quien lo creó lo apaga.
          </P>
        </Section>

        <Section id="compartir" title="12. Compartir anuncios">
          <P>
            Oqupa te ofrece enlaces, imágenes, fichas con código QR y textos para compartir tus
            anuncios en otras apps. Lo que publicas en WhatsApp, Instagram, Facebook u otras apps lo
            publicas tú, bajo las condiciones de esas apps, y eres responsable de que sea veraz y de
            tener los permisos necesarios. Las imágenes y fichas llevan el logotipo de Oqupa y datos
            del anuncio que no debes alterar de forma engañosa. Oqupa no controla lo que terceros
            hacen con lo que compartes.
          </P>
        </Section>

        <Section id="papelera" title="13. Quitar publicaciones y Papelera">
          <P>
            Puedes quitar una publicación en cualquier momento. Deja de verse en Oqupa y pasa a tu
            Papelera durante 30 días, donde puedes restaurarla (vuelve desactivada, sin el
            destacado que tuviera). Las
            publicaciones no tienen fecha de término: siguen publicadas hasta que tú las quites o
            las desactives.
          </P>
          <P>
            Después de los 30 días, o cuando eliminas tu cuenta, Oqupa borra tus datos personales de
            la publicación y conserva los datos de la propiedad — su ubicación y características,
            fotos, historial de precios, la oferta, la descripción sin teléfonos ni correos, cómo
            terminó, los totales de interés, la inmobiliaria que la ofreció y la información de la
            encuesta de cierre —, sin tu nombre, teléfono, correo ni cuenta, como se explica en la{' '}
            <Privacy />. Si algo de lo que conservamos te identifica, como tu cara o tu nombre en una
            foto, puedes pedirnos que lo eliminemos, y si consideras que la dirección o las fotos
            conservadas permiten identificarte, puedes pedir su supresión u oposición.
          </P>
        </Section>

        <Section id="terceros" title="14. Servicios de terceros">
          <P>
            El Servicio puede incluir enlaces o funciones de terceros (por ejemplo, WhatsApp,
            Instagram, Facebook, Google, Google Calendar, Apple, Stripe o servicios de mapas). Su
            uso se rige por los términos y políticas de esos terceros, y Oqupa no es responsable de
            ellos. Si conectas un servicio de terceros, como Google Calendar, nos autorizas a
            acceder a él solo para la función que activaste, y puedes desconectarlo cuando quieras.
          </P>
        </Section>

        <Section id="propiedad-intelectual" title="15. Propiedad intelectual">
          <P>
            El Servicio, la marca Oqupa, su logotipo, su diseño, su software, las estadísticas y
            compilaciones que elabora y demás elementos son propiedad de <strong>Oqupa LLC</strong> o
            de sus licenciantes. Te otorgamos una licencia limitada, personal, no exclusiva,
            intransferible y revocable para usar el Servicio conforme a estos Términos. Ningún otro
            derecho se te concede.
          </P>
          <P>
            Si crees que un contenido publicado en Oqupa infringe tus derechos de autor, tu marca o
            tu imagen, escríbenos a <Mail /> indicando el contenido y tus datos de contacto, y lo
            revisaremos.
          </P>
        </Section>

        <Section id="garantias" title="16. Exclusión de garantías">
          <P>
            En la máxima medida permitida por la ley, el Servicio se ofrece &quot;tal cual&quot; y
            &quot;según disponibilidad&quot;, sin garantías de ningún tipo, expresas o implícitas.
            Aunque aplicamos medidas de seguridad, no garantizamos que el Servicio sea ininterrumpido
            o libre de errores, ni la exactitud de ningún Contenido, cifra o dato. Podemos modificar,
            suspender o discontinuar el Servicio, o cualquier función, cuando sea necesario para
            operarlo, mejorarlo o cumplir la ley; si discontinuamos una función de pago que
            contrataste, te devolveremos la parte no usada.
          </P>
        </Section>

        <Section id="responsabilidad" title="17. Limitación de responsabilidad">
          <P>
            En la máxima medida permitida por la ley, Oqupa LLC, sus afiliadas, directivos,
            empleados, colaboradores y proveedores no serán responsables de daños indirectos,
            incidentales, especiales, consecuentes o punitivos, ni de la pérdida de beneficios,
            ingresos, datos u oportunidades, derivados del uso o la imposibilidad de uso del
            Servicio, ni de la conducta, el Contenido o las operaciones de cualquier usuario o
            tercero, incluidos fraudes, visitas o acuerdos entre usuarios.
          </P>
          <P>
            En la máxima medida permitida por la ley, la responsabilidad total de Oqupa frente a ti
            por cualquier reclamo relacionado con el Servicio no excederá el mayor de: (a) lo que
            hayas pagado a Oqupa en los 12 meses anteriores al hecho que originó el reclamo, o (b)
            cien dólares estadounidenses (US$ 100).
          </P>
          <P>
            Nada en estos Términos excluye ni limita la responsabilidad por dolo o culpa
            inexcusable, ni la que no pueda limitarse por ley, ni los derechos irrenunciables que te
            reconoce la legislación peruana de protección al consumidor y de protección de datos
            personales. Si eres consumidor en el Perú, esta sección no limita la responsabilidad de
            Oqupa por sus propios hechos ni por la idoneidad del servicio que presta; solo precisa
            que Oqupa no responde por los hechos de usuarios o terceros, y el límite del párrafo
            anterior se aplica solo a quienes usan el Servicio para su actividad profesional o
            empresarial.
          </P>
        </Section>

        <Section id="indemnidad" title="18. Indemnidad">
          <P>
            Aceptas mantener indemnes a Oqupa LLC, sus afiliadas, directivos, empleados y
            colaboradores frente a cualquier reclamo de terceros, daño, pérdida o gasto (incluidos
            honorarios razonables de abogados) que surja de tu Contenido, de tu incumplimiento de
            estos Términos o de la ley, de tu conducta o de tus acuerdos con otros usuarios. Esta
            obligación no cubre lo que sea consecuencia de un hecho de Oqupa. Si eres consumidor,
            se limita a los daños que causes por tu culpa, conforme a la ley.
          </P>
        </Section>

        <Section id="terminacion" title="19. Terminación">
          <P>
            Puedes dejar de usar el Servicio y eliminar tu cuenta en cualquier momento desde tu
            perfil o escribiendo a <Mail />. Podemos suspender o cerrar tu cuenta, o dejar de
            ofrecerte el Servicio, conforme a la sección 6. Las secciones que por su naturaleza deban
            subsistir (incluidas las de contenido, conservación de los datos de la propiedad,
            exclusión de garantías, limitación de responsabilidad, indemnidad y ley aplicable)
            seguirán vigentes después de la terminación.
          </P>
        </Section>

        <Section id="tiendas" title="20. Tiendas de aplicaciones">
          <P>
            Si descargaste la aplicación desde App Store o Google Play, estos Términos se celebran
            solo entre tú y Oqupa, no con Apple ni con Google, que no son responsables de la
            aplicación ni de su contenido. La licencia para usar la aplicación te permite usarla en
            dispositivos que te pertenecen o que controlas, según las reglas de uso de la tienda
            correspondiente. Oqupa, y no Apple ni Google, es responsable de su mantenimiento y
            soporte, de cualquier garantía que no pueda excluirse por ley, de atender los reclamos
            sobre la aplicación (incluidos los de responsabilidad por producto, cumplimiento legal y
            protección al consumidor) y de investigar y resolver cualquier reclamo de que la
            aplicación infringe derechos de propiedad intelectual de un tercero. Si la aplicación no
            cumple una garantía aplicable, puedes avisarle a Apple, que te reembolsará lo que
            hayas pagado por la aplicación, si pagaste algo; Apple no tendrá ninguna otra obligación
            de garantía. Declaras que no estás en un país sujeto a embargo de los Estados Unidos ni
            en una lista de personas restringidas de su gobierno. Apple y sus filiales son
            terceros beneficiarios de estos Términos y pueden hacerlos valer frente a ti. También
            debes cumplir las condiciones de la tienda correspondiente y las de los servicios de
            terceros que uses con la aplicación.
          </P>
        </Section>

        <Section id="reclamos" title="21. Reclamos">
          <P>
            Si tienes un reclamo o una queja sobre el Servicio, escríbenos a <Mail /> con tu nombre,
            un medio de contacto y lo que pides. Te responderemos por escrito en un plazo máximo de 15
            días hábiles. Presentar un reclamo ante Oqupa no te impide acudir al Instituto Nacional
            de Defensa de la Competencia y de la Protección de la Propiedad Intelectual (INDECOPI) ni
            a las demás autoridades competentes.
          </P>
        </Section>

        <Section id="ley" title="22. Ley aplicable y controversias">
          <P>
            Estos Términos se rigen por las leyes del estado de Utah, Estados Unidos, sin perjuicio
            de las normas imperativas del Perú que te sean aplicables, incluidas las del Código de
            Protección y Defensa del Consumidor (Ley N° 29571) y la Ley N° 29733 de Protección de
            Datos Personales. Antes de iniciar cualquier reclamo, te pedimos que nos escribas a{' '}
            <Mail /> para intentar resolverlo de buena fe.
          </P>
          <P>
            Si usas el Servicio como consumidor en el Perú, puedes acudir al INDECOPI y a los
            jueces del Perú que correspondan, y nada en estos Términos te obliga a litigar fuera del
            Perú ni a someterte a arbitraje. Si usas el Servicio para tu actividad profesional o
            empresarial (por ejemplo, como agente inmobiliario o inmobiliaria) y la ley no te
            considera consumidor, cualquier
            controversia con Oqupa se someterá a los tribunales estatales o federales del condado de
            Salt Lake, Utah, Estados Unidos, salvo que la ley imperativa disponga otra cosa.
          </P>
        </Section>

        <Section id="cambios" title="23. Cambios a estos Términos">
          <P>
            Podemos modificar estos Términos cuando cambiemos o agreguemos funciones, cuando cambie
            la ley o para mejorar la seguridad o la claridad del Servicio. Publicaremos la versión
            actualizada con su fecha. Si un cambio es importante, te avisaremos por el Servicio o
            por correo electrónico con al menos 15 días de anticipación, salvo que la ley o la
            seguridad del Servicio exijan aplicarlo antes. Si sigues usando el Servicio después de
            que se aplique, aceptas los Términos actualizados. Si no estás de acuerdo, puedes dejar
            de usar el Servicio y eliminar tu cuenta sin ninguna penalidad, y si el cambio afecta un
            destacado u otra función de pago en curso, te devolveremos la parte no usada.
          </P>
        </Section>

        <Section id="generales" title="24. Disposiciones generales">
          <P>
            Estos Términos, junto con la Política de privacidad y las condiciones que se muestran al
            contratar una función de pago, constituyen el acuerdo completo entre tú y Oqupa sobre el
            Servicio. Si alguna disposición es inválida o no puede aplicarse según la ley que
            corresponda, se aplicará en la medida permitida y las demás seguirán vigentes. Que no
            ejerzamos un derecho no implica que renunciemos a él. Podemos ceder estos Términos a una
            empresa que continúe el Servicio, sin disminuir tus derechos; tú no puedes cederlos sin
            nuestro consentimiento. No somos responsables de incumplimientos causados por caso
            fortuito o fuerza mayor, conforme al artículo 1315 del Código Civil peruano. Nada en estos Términos crea una relación de
            sociedad, empleo, agencia o representación entre tú y Oqupa. Si existe una traducción,
            prevalece la versión en español.
          </P>
        </Section>

        <Section id="contacto" title="25. Contacto">
          <P>Si tienes preguntas sobre estos Términos, escríbenos a <Mail />.</P>
          <P>
            <strong>Oqupa LLC</strong>
            <br />
            4915 NE 57th Court, Vancouver, WA 98661, Estados Unidos
          </P>
        </Section>

        {/* 26 — required by the CC BY-IGO 3.0 licence of the district
            outlines the app uses to place each listing in its district
            (map plan step 1, ADR-031). The app's "Términos" opens this page. */}
        <Section id="creditos" title="26. Créditos de datos">
          <P>Límites distritales: Instituto Geográfico Nacional (IGN), Perú, vía OCHA HDX.</P>
        </Section>
      </div>
    </div>
  )
}
