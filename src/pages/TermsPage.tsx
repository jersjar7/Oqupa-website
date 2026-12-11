import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { termsLastUpdated } from '@/lib/legalLastUpdated'

// Rewritten 2026-11-28 (Jerson: "review all our terms and adjust them according
// to how other companies do it, with their wording and style"), on the pattern
// of large marketplaces (Airbnb's terms, Mercado Libre's): broad, "podemos",
// examples rather than exhaustive lists, no commitment the team would have to
// operate. Every fact stays true: publishing is free (ADR-052), a full refund
// within 24 hours of the boost starting, from the payment history (ADR-049,
// ADR-080 — 48 kept for purchases made while 48 was shown; the boost belongs
// to its listing, pauses when deactivated, no refund on removal), Oqupa is a neutral catálogo
// (ADR-022), listings do not expire (ADR-014). Mandatory Peruvian consumer and
// data-protection rights are preserved in every limiting clause.

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="font-serif text-sm font-normal text-text-primary">{title}</h2>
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
    <a href="mailto:admin@oqupa.com" className="text-primary hover:text-primary-hover hover:underline">
      admin@oqupa.com
    </a>
  )
}

export default function TermsPage() {
  // Sets the title, the description and — the part that matters for search —
  // a canonical link. Every route serves the same index.html, so without one
  // Google sees this page and the homepage as the same document.
  useDocumentMeta({
    title: 'Términos de Servicio - Oqupa',
    description: 'Condiciones de uso de Oqupa, el catálogo de propiedades de Piura.',
    url: 'https://oqupa.com/terms',
  })

  return (
    <div className="mx-auto max-w-3xl px-4 pt-32 pb-16 sm:px-6 lg:px-8">
      <h1 className="font-serif text-[28px] font-normal text-text-primary">
        Términos de Servicio
      </h1>
      <p className="mt-2 font-serif italic font-light text-sm text-text-secondary">
        Última actualización: {termsLastUpdated}
      </p>

      <div className="mt-8 space-y-6 font-serif text-xs font-light">
        <Section title="1. Aceptación de los Términos">
          <P>
            Estos Términos de Servicio (los &quot;Términos&quot;) son un contrato entre tú y{' '}
            <strong>Oqupa LLC</strong>, una empresa registrada en Utah, Estados Unidos
            (&quot;Oqupa&quot;, &quot;nosotros&quot;), y regulan el uso de la aplicación, el sitio web
            oqupa.com y los demás servicios de Oqupa (en conjunto, el &quot;Servicio&quot;). Al acceder,
            registrarte o usar el Servicio, aceptas estos Términos. Si no estás de acuerdo, no uses
            el Servicio. Nuestra{' '}
            <Link to="/privacy" className="text-primary hover:text-primary-hover hover:underline">
              Política de Privacidad
            </Link>{' '}
            explica cómo tratamos tus datos personales.
          </P>
        </Section>

        <Section title="2. Qué es Oqupa">
          <P>
            Oqupa es una plataforma tecnológica que permite publicar y buscar anuncios de propiedades
            inmobiliarias en el Perú y poner en contacto a quienes los publican con quienes los buscan.
          </P>
          <P>
            Oqupa no es corredor, agente inmobiliario, propietario, arrendador, vendedor ni comprador,
            y no es parte de ningún acuerdo, operación, visita o pago entre usuarios. No
            inspeccionamos las propiedades ni verificamos la titularidad, la identidad, la solvencia ni
            las intenciones de los usuarios, y no garantizamos la existencia, el estado, la legalidad,
            el precio ni la disponibilidad de ninguna propiedad. Cualquier acuerdo que celebres con
            otro usuario es exclusivamente entre ustedes, y eres el único responsable de tus
            decisiones.
          </P>
          <P>
            Las verificaciones que realizamos (por ejemplo, de correo electrónico o de número de
            teléfono) no confirman la identidad de una persona ni la veracidad de sus anuncios. Las
            ubicaciones, medidas, precios, fotos, estadísticas y demás datos que se muestran pueden
            ser aproximados o provenir de los usuarios. Te recomendamos verificar por tu cuenta toda
            la información y la propiedad antes de entregar dinero o firmar cualquier documento.
            Ninguna información del Servicio, incluidos precios comparables, estadísticas o notas
            sobre un anuncio, constituye una tasación ni una opinión profesional legal, financiera o inmobiliaria.
          </P>
        </Section>

        <Section title="3. Cuentas">
          <P>
            Debes tener al menos 18 años y capacidad legal para contratar. Al crear una cuenta, te
            comprometes a proporcionar información veraz y mantenerla actualizada, a verificar tu
            número de teléfono cuando te lo pidamos y a mantener la confidencialidad de tus
            credenciales. Eres responsable de toda la actividad que ocurra en tu cuenta. Si crees que
            alguien la usó sin tu autorización, escríbenos a <Mail />.
          </P>
          <P>
            Podemos pedirte información o verificaciones adicionales en cualquier momento, y negar,
            limitar o condicionar el acceso a una cuenta o a una función cuando lo consideremos
            necesario.
          </P>
        </Section>

        <Section title="4. Tu contenido">
          <P>
            Tú eres responsable del contenido que publicas o envías en Oqupa, incluidos anuncios,
            fotos, descripciones, precios y mensajes (tu &quot;Contenido&quot;).
            Declaras que eres el propietario de la propiedad o que tienes autorización para
            anunciarla, que tienes los derechos sobre las fotos y textos que publicas, y que tu
            Contenido es veraz y cumple la ley.
          </P>
          <P>
            Conservas la titularidad de tu Contenido. Al publicarlo, otorgas a Oqupa una licencia no
            exclusiva, mundial, gratuita, transferible y sublicenciable para usar, reproducir, adaptar,
            modificar (por ejemplo, recortar, reordenar o mejorar fotos), traducir, distribuir,
            exhibir y promocionar tu Contenido, en Oqupa y fuera de ella (incluidos sitios web, redes
            sociales y publicidad), en cualquier medio y formato. La licencia dura mientras el
            Contenido esté en Oqupa y el tiempo razonable que sea necesario después de que lo retires
            (por ejemplo, para copias de seguridad o piezas publicitarias ya difundidas). Esta licencia
            no incluye tus datos personales, como tu número de teléfono o tu correo, que tratamos solo
            según nuestra Política de Privacidad.
          </P>
          <P>
            Podemos decidir cómo y dónde se muestra el Contenido, incluido su orden, formato y
            visibilidad. Si nos envías comentarios o sugerencias, podemos usarlos libremente y sin
            ninguna obligación contigo.
          </P>
        </Section>

        <Section title="5. Normas de uso">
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

        <Section title="6. Moderación y medidas">
          <P>
            Podemos, sin estar obligados a ello, revisar, editar, ocultar, limitar o eliminar cualquier
            Contenido; limitar el uso de funciones (por ejemplo, cuántos contactos puedes ver); y
            suspender o cerrar cuentas, en cualquier momento, con o sin aviso, cuando consideremos que
            se incumplen estos Términos o la ley, o para proteger a los usuarios, a terceros o a Oqupa.
            Puedes reportar anuncios desde el Servicio, o cualquier otro problema desde Ayuda.
          </P>
        </Section>

        <Section title="7. Comunicaciones">
          <P>
            Oqupa, directamente o a través de cualquier miembro de su equipo, puede contactarte por los
            medios que nos hayas proporcionado (por ejemplo, llamadas, WhatsApp, SMS, correo
            electrónico o notificaciones) sobre tu cuenta, tus anuncios, tus pagos y el funcionamiento
            del Servicio, incluidas consultas y encuestas sobre tu experiencia.
          </P>
        </Section>

        <Section title="8. Funciones de pago">
          <P>
            Publicar y buscar anuncios en Oqupa es <strong>gratuito</strong>. Oqupa ofrece funciones de
            pago opcionales, como los <strong>destacados</strong>, que dan a un anuncio un lugar
            preferente en el Servicio durante el período contratado. El precio y las condiciones se muestran antes de
            confirmar la compra. Un destacado no garantiza contactos, visitas, ventas, alquileres ni
            ningún otro resultado.
          </P>
          <P>
            Los pagos se procesan a través de <strong>Stripe, Inc.</strong> Al completar un pago,
            autorizas el cargo correspondiente a tu método de pago. Oqupa no almacena información de
            tarjetas: esa información la procesa y custodia Stripe. Podemos modificar precios y
            funciones de pago, o crear otras nuevas; los cambios no afectan a las compras ya
            realizadas.
          </P>
        </Section>

        <Section title="9. Reembolsos">
          <P>
            Un destacado pertenece solo a la publicación para la que lo compraste: no se puede pasar a
            otra. Si la desactivas, los días que no usaste se guardan y continúan cuando la vuelvas a
            activar. Si eliminas una publicación destacada, no corresponde reembolso.
          </P>
          <P>
            Puedes solicitar el <strong>reembolso completo</strong> de un destacado dentro de las{' '}
            <strong>primeras 24 horas</strong> desde que empieza, desde tu historial de pagos en la
            aplicación o en el sitio web. Las compras hechas cuando la aplicación indicaba un plazo de
            48 horas conservan ese plazo de 48 horas. Pasado el plazo, los pagos no son reembolsables,
            salvo que la ley aplicable disponga otra cosa. Los reembolsos se acreditan al método de pago original; el plazo de acreditación
            depende del emisor. Un destacado reembolsado deja de estar activo. Podemos negar
            reembolsos cuando detectemos un uso abusivo. Si cerramos tu cuenta por incumplir estos
            Términos, o si la eliminas, no corresponde reembolso fuera del plazo anterior, salvo que
            la ley disponga otra cosa.
          </P>
        </Section>

        <Section title="10. Programa de Agentes Inmobiliarios">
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

        <Section title="11. Servicios de terceros">
          <P>
            El Servicio puede incluir enlaces o funciones de terceros (por ejemplo, WhatsApp, Google,
            Apple, Stripe o servicios de mapas). Su uso se rige por los términos y políticas de esos
            terceros, y Oqupa no es responsable de ellos.
          </P>
        </Section>

        <Section title="12. Propiedad intelectual">
          <P>
            El Servicio, la marca Oqupa, su logotipo, su diseño, su software y demás elementos son
            propiedad de <strong>Oqupa LLC</strong> o de sus licenciantes. Te otorgamos una licencia
            limitada, personal, no exclusiva, intransferible y revocable para usar el Servicio conforme
            a estos Términos. Ningún otro derecho se te concede.
          </P>
        </Section>

        <Section title="13. Exclusión de garantías">
          <P>
            En la máxima medida permitida por la ley, el Servicio se ofrece &quot;tal cual&quot; y
            &quot;según disponibilidad&quot;, sin garantías de ningún tipo, expresas o implícitas.
            Aunque aplicamos medidas de seguridad, no garantizamos que el Servicio sea ininterrumpido
            o libre de errores, ni la exactitud de ningún Contenido o dato.
            Podemos modificar, suspender o discontinuar el Servicio, o cualquier función, en cualquier
            momento.
          </P>
        </Section>

        <Section title="14. Limitación de responsabilidad">
          <P>
            En la máxima medida permitida por la ley, Oqupa LLC, sus afiliadas, directivos, empleados,
            colaboradores y proveedores no serán responsables de daños indirectos, incidentales,
            especiales, consecuentes o punitivos, ni de la pérdida de beneficios, ingresos, datos u
            oportunidades, derivados del uso o la imposibilidad de uso del Servicio, ni de la conducta,
            el Contenido o las operaciones de cualquier usuario o tercero, incluidos fraudes, visitas o
            acuerdos entre usuarios.
          </P>
          <P>
            En la máxima medida permitida por la ley, la responsabilidad total de Oqupa frente a ti por
            cualquier reclamo relacionado con el Servicio no excederá el mayor de: (a) lo que hayas
            pagado a Oqupa en los 12 meses anteriores al hecho que originó el reclamo, o (b) cien
            dólares estadounidenses (US$ 100).
          </P>
          <P>
            Nada en estos Términos excluye ni limita la responsabilidad por dolo o culpa inexcusable,
            ni la que no pueda limitarse por ley, ni los derechos irrenunciables que te reconoce la legislación peruana de protección al consumidor.
          </P>
        </Section>

        <Section title="15. Indemnidad">
          <P>
            Aceptas mantener indemnes a Oqupa LLC, sus afiliadas, directivos, empleados y
            colaboradores frente a cualquier reclamo, daño, pérdida o gasto (incluidos honorarios
            razonables de abogados) que surja de tu Contenido, de tu incumplimiento de estos Términos
            o de la ley, de tu conducta o de tus acuerdos con otros usuarios.
          </P>
        </Section>

        <Section title="16. Terminación">
          <P>
            Puedes dejar de usar el Servicio y eliminar tu cuenta en cualquier momento desde tu perfil
            o escribiendo a <Mail />. Podemos suspender o cerrar tu cuenta, o dejar de ofrecerte el
            Servicio, en cualquier momento conforme a la sección 6. Las secciones que por su naturaleza
            deban subsistir (incluidas las de contenido, exclusión de garantías, limitación de
            responsabilidad, indemnidad y ley aplicable) seguirán vigentes después de la terminación.
          </P>
        </Section>

        <Section title="17. Tiendas de aplicaciones">
          <P>
            Si descargaste la aplicación desde App Store o Google Play, estos Términos se celebran
            solo entre tú y Oqupa, no con Apple ni con Google, que no son responsables de la
            aplicación, de su mantenimiento ni de ningún reclamo relacionado con ella. Apple, Google y
            sus filiales son terceros beneficiarios de estos Términos y pueden hacerlos valer frente a
            ti. También debes cumplir las condiciones de la tienda correspondiente.
          </P>
        </Section>

        <Section title="18. Ley aplicable y controversias">
          <P>
            Estos Términos se rigen por las leyes del estado de Utah, Estados Unidos, sin perjuicio de
            las normas imperativas del Perú que te sean aplicables, incluidas las de protección al
            consumidor y la Ley N° 29733 de Protección de Datos Personales. Antes de iniciar cualquier
            reclamo, te pedimos que nos escribas a <Mail /> para intentar resolverlo de buena fe.
          </P>
        </Section>

        <Section title="19. Cambios a estos Términos">
          <P>
            Podemos modificar estos Términos en cualquier momento. Publicaremos la versión actualizada
            con su fecha y, cuando lo consideremos oportuno, podremos avisarte por el Servicio o por
            correo electrónico. Si sigues usando el Servicio después de un cambio, aceptas los
            Términos actualizados. Si no estás de acuerdo con los cambios, puedes dejar de usar el
            Servicio y eliminar tu cuenta.
          </P>
        </Section>

        <Section title="20. Disposiciones generales">
          <P>
            Estos Términos, junto con la Política de Privacidad y las condiciones que se muestran al
            contratar una función de pago, constituyen el acuerdo completo entre tú y
            Oqupa sobre el Servicio. Si alguna disposición es inválida, las demás seguirán vigentes.
            Que no ejerzamos un derecho no implica que renunciemos a él. Podemos ceder estos Términos;
            tú no puedes cederlos sin nuestro consentimiento. No somos responsables de
            incumplimientos causados por hechos fuera de nuestro control razonable. Nada en estos
            Términos crea una relación de sociedad, empleo, agencia o representación entre tú y Oqupa.
            Si existe una traducción, prevalece la versión en español.
          </P>
        </Section>

        <Section title="21. Contacto">
          <P>
            Si tienes preguntas sobre estos Términos, escríbenos a <Mail />.
          </P>
          <P>
            <strong>Oqupa LLC</strong>
          </P>
        </Section>

        {/* 22 — required by the CC BY-IGO 3.0 licence of the district
            outlines the app uses to place each listing in its district
            (map plan step 1, ADR-031). The app's "Términos" opens this page. */}
        <Section title="22. Créditos de datos">
          <P>Límites distritales: Instituto Geográfico Nacional (IGN), Perú, vía OCHA HDX.</P>
        </Section>
      </div>
    </div>
  )
}
