// @vitest-environment jsdom
import {beforeEach, describe, expect, it} from 'vitest'
import {loadRememberPreference, setRememberPreference} from './credentialStore'

beforeEach(() => localStorage.clear())

describe('credential persistence preference', () => {
  it('defaults to session-only storage and persists the explicit choice', () => {
    expect(loadRememberPreference()).toBe(false)
    setRememberPreference(true)
    expect(loadRememberPreference()).toBe(true)
    setRememberPreference(false)
    expect(loadRememberPreference()).toBe(false)
  })
})
