import { Body, Button, Container, Head, Html, Img, Link, Preview, Section, Text } from '@react-email/components'
import type { Bloque } from '@/lib/templates'

const AZUL = '#1b2a4a'
const DORADO = '#b8924a'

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
      <Body style={{ backgroundColor: '#f4f1ec', margin: 0, padding: '24px 0', fontFamily: 'Helvetica, Arial, sans-serif' }}>
        <Container style={{ maxWidth: 560, backgroundColor: '#ffffff', borderRadius: 12, overflow: 'hidden' }}>
          <Section style={{ backgroundColor: AZUL, padding: '18px 28px' }}>
            <Text style={{ color: '#fff', fontSize: 16, fontWeight: 700, margin: 0, letterSpacing: 0.3 }}>
              Grupo Educacional San Amaro
            </Text>
          </Section>
          {imagen ? <Img src={imagen} alt="" width="560" style={{ display: 'block', width: '100%', height: 'auto' }} /> : null}
          <Section style={{ padding: '24px 28px' }}>
            {alerta ? (
              <Text style={{ color: '#9a3412', fontWeight: 700, fontSize: 13, margin: '0 0 12px' }}>AVISO INTERNO</Text>
            ) : null}
            {bloques.map((b, i) =>
              b.tipo === 'boton' ? (
                <Section key={i} style={{ textAlign: 'center', margin: '18px 0' }}>
                  <Button
                    href={b.url}
                    style={{
                      backgroundColor: b.texto.toLowerCase().includes('cancelar') ? '#ffffff' : DORADO,
                      color: b.texto.toLowerCase().includes('cancelar') ? '#555' : '#fff',
                      border: b.texto.toLowerCase().includes('cancelar') ? '1px solid #ccc' : 'none',
                      padding: '12px 24px',
                      borderRadius: 8,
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
                  {b.texto}
                </Text>
              ),
            )}
          </Section>
          <Section style={{ backgroundColor: '#faf8f5', padding: '16px 28px' }}>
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
