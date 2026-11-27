import { InscritosView } from '@/components/admin/InscritosView'

export default async function Inscritos({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-navy">Inscritos</h1>
      <InscritosView base="/admin/inscritos" sp={sp} />
    </div>
  )
}
