'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { assertAdmin } from '@/lib/auth'
import { audit } from '@/lib/audit'
import { createAdminClient } from '@/lib/supabase/admin'
import { slugUnico } from '@/lib/slug'

const BACK = '/admin/institutos'
const volver = (ok?: string, err?: string): never => redirect(`${BACK}?${new URLSearchParams({ ...(ok ? { ok } : {}), ...(err ? { err } : {}) })}`)
const Nombre = z.string().trim().min(2, 'Nombre muy corto').max(100)

export async function agregarInstituto(form: FormData) {
  const admin = await assertAdmin()
  const n = Nombre.safeParse(form.get('nombre'))
  if (!n.success) volver(undefined, n.error.issues[0].message)
  const db = createAdminClient()
  const { data } = await db.from('institutos').select('slug, orden')
  const orden = Math.max(0, ...(data ?? []).map((i) => i.orden as number)) + 1
  const { error } = await db.from('institutos').insert({ nombre: n.data!, slug: slugUnico(n.data!, (data ?? []).map((i) => i.slug as string)), orden })
  if (error) volver(undefined, error.code === '23505' ? 'Ya existe un instituto con ese nombre.' : error.message)
  await audit({ userId: admin.id, accion: 'crear', entidad: 'instituto', despues: { nombre: n.data } })
  volver('Instituto agregado')
}

export async function renombrarInstituto(form: FormData) {
  const admin = await assertAdmin()
  const id = z.string().uuid().parse(form.get('id'))
  const n = Nombre.safeParse(form.get('nombre'))
  if (!n.success) volver(undefined, n.error.issues[0].message)
  const { error } = await createAdminClient().from('institutos').update({ nombre: n.data }).eq('id', id)
  if (error) volver(undefined, error.code === '23505' ? 'Ya existe un instituto con ese nombre.' : error.message)
  await audit({ userId: admin.id, accion: 'editar', entidad: 'instituto', entidadId: id, despues: { nombre: n.data } })
  volver('Nombre actualizado')
}

export async function alternarInstituto(form: FormData) {
  const admin = await assertAdmin()
  const id = z.string().uuid().parse(form.get('id'))
  const activo = form.get('activo') === '1'
  await createAdminClient().from('institutos').update({ activo }).eq('id', id)
  await audit({ userId: admin.id, accion: activo ? 'activar' : 'desactivar', entidad: 'instituto', entidadId: id })
  volver(activo ? 'Instituto activado' : 'Instituto desactivado')
}

export async function mover(form: FormData) {
  const admin = await assertAdmin()
  const id = z.string().uuid().parse(form.get('id'))
  const dir = Number(form.get('dir')) === -1 ? -1 : 1
  const db = createAdminClient()
  const { data } = await db.from('institutos').select('id, orden').order('orden')
  const lista = data ?? []
  const idx = lista.findIndex((i) => i.id === id)
  const otro = lista[idx + dir]
  if (idx < 0 || !otro) volver()
  await db.from('institutos').update({ orden: otro.orden }).eq('id', id)
  await db.from('institutos').update({ orden: lista[idx].orden }).eq('id', otro.id)
  await audit({ userId: admin.id, accion: 'reordenar', entidad: 'instituto', entidadId: id })
  volver('Orden actualizado')
}
