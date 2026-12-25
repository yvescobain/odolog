import { renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'

import { useSaveKeys } from '@/shared/lib/hooks/useSaveKeys'

it('같은 내용을 다시 보내면 같은 번호, 고쳤거나 이미 저장됐으면 새 번호', () => {
  const { result } = renderHook(() => useSaveKeys())
  const { keyFor, saved } = result.current
  const first = keyFor({ amount: 1000 })

  expect(first).toMatch(/^[0-9a-f-]{36}$/)
  expect(keyFor({ amount: 1000 })).toBe(first)
  expect(keyFor({ amount: 2000 })).not.toBe(first)

  saved({ amount: 1000 })
  expect(keyFor({ amount: 1000 })).not.toBe(first)
})
