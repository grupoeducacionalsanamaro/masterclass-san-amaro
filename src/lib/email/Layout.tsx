import { Body, Button, Container, Head, Html, Img, Link, Preview, Section, Text } from '@react-email/components'
import type { Bloque } from '@/lib/templates'

const NEGRO = '#0d0d0d'

export function CorreoLayout({
  preview,
  bloques,
  imagen,
  alerta,
}: {
  preview: string
  bloques: Bloque[]
  imagen?: string | null
  alerta?: boolean
}) {
  return (
    <Html lang="es">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: '#f5f5f3', margin: 0, padding: '28px 0', fontFamily: 'Helvetica, Arial, sans-serif' }}>
        <Container style={{ maxWidth: 560, backgroundColor: '#ffffff', borderRadius: 20, overflow: 'hidden', border: '1px solid #e0e0e0' }}>
          <Section style={{ backgroundColor: NEGRO, padding: '22px 30px' }}>
            <Text style={{ color: '#fff', fontSize: 13, fontWeight: 600, margin: 0, letterSpacing: 2, textTransform: 'uppercase' }}>
              Grupo Educacional San Amaro
            </Text>
          </Section>
          {imagen ? <Img src={imagen} alt="" width="560" style={{ display: 'block', width: '100%', height: 'auto' }} /> : null}
          <Section style={{ padding: '30px 30px 26px' }}>
            {alerta ? (
              <Text style={{ color: '#9a3412', fontWeight: 700, fontSize: 13, margin: '0 0 12px' }}>AVISO INTERNO</Text>
            ) : null}
            {bloques.map((b, i) =>
              b.tipo === 'boton' ? (
                <Section key={i} style={{ textAlign: 'center', margin: '18px 0' }}>
                  <Button
                    href={b.url}
                    style={{
                      backgroundColor: b.texto.toLowerCase().includes('cancelar') ? '#ffffff' : NEGRO,
                      color: b.texto.toLowerCase().includes('cancelar') ? '#45423c' : '#fff',
                      border: b.texto.toLowerCase().includes('cancelar') ? '1.5px solid #bdbab3' : 'none',
                      padding: '14px 28px',
                      borderRadius: 100,
                      fontWeight: 700,
                      fontSize: 15,
                      textDecoration: 'none',
                    }}
                  >
                    {b.texto}
                  </Button>
                </Section>
              ) : (
                <Text key={i} style={{ fontSize: 15, lineHeight: '24px', color: '#222', margin: '0 0 14px', whiteSpace: 'pre-line' }}>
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
          <Section style={{ backgroundColor: '#f5f5f3', padding: '18px 30px' }}>
            <Text style={{ color: '#777', fontSize: 12, margin: 0, lineHeight: '18px' }}>
              Grupo Educacional San Amaro · Chile ·{' '}
              <Link href="https://sanamaro.cl" style={{ color: '#777' }}>
                sanamaro.cl
              </Link>
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}
