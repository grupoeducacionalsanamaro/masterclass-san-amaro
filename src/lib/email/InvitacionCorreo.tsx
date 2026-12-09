import { Body, Button, Container, Head, Html, Img, Link, Preview, Section, Text } from '@react-email/components'
import type { Bloque } from '@/lib/templates'

const NEGRO = '#0d0d0d'
const TINTA = '#222222'
const GRIS = '#6b6860'
const LINEA = '#e4e2dc'
const SERIF = 'Georgia, "Times New Roman", serif'
const SANS = 'Helvetica, Arial, sans-serif'

export interface TarjetaMasterclass {
  titulo: string
  instituto: string
  fecha: string
  hora: string
  docente: string | null
  imagen: string | null
  url: string
}

export function InvitacionCorreo({
  preview,
  instituto,
  intro,
  tarjetas,
  urlBaja,
  sitio,
}: {
  preview: string
  instituto: string
  intro: Bloque[]
  tarjetas: TarjetaMasterclass[]
  urlBaja: string
  sitio: string
}) {
  return (
    <Html lang="es">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: '#ecebe7', margin: 0, padding: '28px 0', fontFamily: SANS }}>
        <Container style={{ maxWidth: 600, backgroundColor: '#ffffff', borderRadius: 24, overflow: 'hidden', border: `1px solid ${LINEA}` }}>
          {/* Cabecera */}
          <Section style={{ backgroundColor: NEGRO, padding: '34px 36px 38px' }}>
            <Text style={{ color: '#a9a69e', fontSize: 11, fontWeight: 700, letterSpacing: 3, textTransform: 'uppercase', margin: '0 0 22px' }}>Grupo Educacional San Amaro</Text>
            <Text style={{ color: '#ffffff', fontFamily: SERIF, fontSize: 34, lineHeight: '40px', fontWeight: 400, margin: 0 }}>
              Masterclass gratuitas, online y en vivo
            </Text>
            <Text style={{ color: '#cfccc4', fontSize: 15, lineHeight: '22px', margin: '14px 0 0' }}>{instituto}</Text>
          </Section>

          {/* Presentación */}
          <Section style={{ padding: '30px 36px 6px' }}>
            {intro.map((b, i) =>
              b.tipo === 'boton' ? null : (
                <Text key={i} style={{ fontSize: 16, lineHeight: '26px', color: TINTA, margin: '0 0 14px', whiteSpace: 'pre-line' }}>
                  {b.partes.map((p, k) =>
                    p.t === 'enlace' ? (
                      <Link key={k} href={p.url} style={{ color: NEGRO, fontWeight: 600, textDecoration: 'underline' }}>
                        {p.v}
                      </Link>
                    ) : (
                      <span key={k}>{p.v}</span>
                    ),
                  )}
                </Text>
              ),
            )}
          </Section>

          {/* Masterclass disponibles */}
          <Section style={{ padding: '4px 36px 10px' }}>
            <Text style={{ fontSize: 11, fontWeight: 700, letterSpacing: 2.5, textTransform: 'uppercase', color: GRIS, margin: '0 0 14px' }}>Disponibles ahora</Text>
            {tarjetas.map((t, i) => (
              <Section key={i} style={{ border: `1px solid ${LINEA}`, borderRadius: 18, overflow: 'hidden', margin: '0 0 20px' }}>
                {t.imagen ? <Img src={t.imagen} alt={t.titulo} width="526" style={{ display: 'block', width: '100%', height: 'auto' }} /> : null}
                <Section style={{ padding: '20px 22px 22px' }}>
                  <Text style={{ fontSize: 11, fontWeight: 700, letterSpacing: 2, textTransform: 'uppercase', color: GRIS, margin: '0 0 8px' }}>{t.instituto}</Text>
                  <Text style={{ fontFamily: SERIF, fontSize: 22, lineHeight: '28px', color: NEGRO, margin: '0 0 12px' }}>{t.titulo}</Text>
                  <Text style={{ fontSize: 14.5, lineHeight: '22px', color: TINTA, margin: 0 }}>
                    <b>{t.fecha}</b>
                    <br />
                    {t.hora} hrs (hora de Chile) · Online y gratuita
                    {t.docente ? (
                      <>
                        <br />
                        Con {t.docente}
                      </>
                    ) : null}
                  </Text>
                  <Section style={{ margin: '18px 0 0' }}>
                    <Button
                      href={t.url}
                      style={{ backgroundColor: NEGRO, color: '#ffffff', borderRadius: 100, padding: '14px 28px', fontSize: 15, fontWeight: 700, textDecoration: 'none', display: 'inline-block' }}
                    >
                      Reservar mi cupo
                    </Button>
                  </Section>
                  <Text style={{ fontSize: 12.5, color: GRIS, margin: '10px 0 0' }}>Un clic: usamos los datos que ya nos diste, sin volver a llenar nada.</Text>
                </Section>
              </Section>
            ))}
          </Section>

          {/* Pie */}
          <Section style={{ backgroundColor: '#f5f5f3', padding: '22px 36px' }}>
            <Text style={{ color: GRIS, fontSize: 12, lineHeight: '19px', margin: 0 }}>
              Recibes este correo porque dejaste tus datos en uno de nuestros formularios. Si no quieres recibir más invitaciones,{' '}
              <Link href={urlBaja} style={{ color: GRIS, textDecoration: 'underline' }}>
                puedes darte de baja aquí
              </Link>
              .
            </Text>
            <Text style={{ color: GRIS, fontSize: 12, margin: '10px 0 0' }}>
              Grupo Educacional San Amaro · Chile ·{' '}
              <Link href={sitio} style={{ color: GRIS }}>
                sanamaro.cl
              </Link>
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}
