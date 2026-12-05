import { beforeEach, describe, expect, it, vi } from 'vitest'

const toastError = vi.fn()
vi.mock('sonner', () => ({ toast: { error: (...a: unknown[]) => toastError(...a), success: vi.fn(), warning: vi.fn() } }))

import { handleCrudError } from './error-handling'
import type { KeygenApiError } from '@/lib/types/errors'

// The shape the client throws for an API error response.
const apiError = (status: number, detail: string) =>
  ({ name: 'KeygenApiError', message: detail, status, code: `HTTP_${status}`, title: 'Unprocessable resource', detail, errors: [{ title: 'Unprocessable resource', detail }] }) as unknown as KeygenApiError

beforeEach(() => {
  toastError.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('handleCrudError', () => {
  it("a custom headline keeps Keygen's reason underneath", () => {
    handleCrudError(apiError(422, 'is not suspended'), 'update', 'License', { customMessage: 'Failed to reinstate license' })
    expect(toastError).toHaveBeenCalledWith('Failed to reinstate license', { description: 'is not suspended' })
  })

  it('without a custom headline the reason is the headline, shown once', () => {
    handleCrudError(apiError(422, 'is not suspended'), 'update', 'License')
    expect(toastError).toHaveBeenCalledWith('is not suspended', undefined)
  })

  it('other API failures keep their reason too', () => {
    handleCrudError(apiError(409, 'is already taken'), 'create', 'License', { customMessage: 'Failed to create license' })
    expect(toastError).toHaveBeenCalledWith('Failed to create license', { description: 'is already taken' })
  })
})
