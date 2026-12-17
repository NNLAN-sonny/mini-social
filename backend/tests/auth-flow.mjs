import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'

const base = process.env.AUTH_TEST_URL
const loginName = process.env.AUTH_TEST_LOGIN
const password = process.env.AUTH_TEST_PASSWORD
assert(base && loginName && password, 'Set the loopback URL and disposable sample credentials.')
assert(['127.0.0.1', 'localhost'].includes(new URL(base).hostname), 'Run against a local test backend.')
assert(loginName.startsWith('auth-check-') && loginName.endsWith('@seed.example.invalid'),
  'Use a disposable copy of the seeded Viewer.')

class Browser {
  constructor(cookies = new Map()) {
    this.cookies = new Map(cookies)
  }

  async request(path, method = 'GET', body, csrf) {
    const headers = { Accept: 'application/json' }
    if (this.cookies.size) {
      headers.Cookie = [...this.cookies].map(([name, value]) => name + '=' + value).join('; ')
    }
    if (body) headers['Content-Type'] = 'application/json'
    if (csrf) headers[csrf.headerName] = csrf.token
    const response = await fetch(base + '/api/v1/auth/' + path, {
      method, headers, body: body ? JSON.stringify(body) : undefined,
    })
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(';', 1)[0]
      const separator = pair.indexOf('=')
      const name = pair.slice(0, separator)
      const value = pair.slice(separator + 1)
      if (value) this.cookies.set(name, value)
      else this.cookies.delete(name)
    }
    return response
  }

  async csrf() {
    const response = await this.request('csrf')
    assert.equal(response.status, 200, 'CSRF token endpoint')
    return response.json()
  }

  async login(password, expected = 200) {
    const response = await this.request('login', 'POST', { loginName, password }, await this.csrf())
    assert.equal(response.status, expected, 'login status')
    return response
  }
}

const browser = new Browser()
const other = new Browser()
const newPassword = 'Test-' + randomBytes(24).toString('base64url')
assert.equal((await browser.request('me')).status, 401)
assert.equal((await browser.request('login', 'POST', { loginName, password })).status, 403)

const signedIn = await browser.login(password)
assert(signedIn.headers.getSetCookie().some(cookie => /;\s*httponly/i.test(cookie)))
assert.equal((await signedIn.json()).mustChangePassword, true)
assert.equal((await (await browser.request('me')).json()).role, 'Viewer')
await other.login(password)

const stale = new Browser(browser.cookies)
const changeBody = { currentPassword: password, newPassword }
const changeToken = await browser.csrf()
assert.equal((await browser.request('change-password', 'POST', changeBody)).status, 403)
const changed = await browser.request('change-password', 'POST', changeBody, changeToken)
assert.equal(changed.status, 200, 'change password with current password and CSRF')
assert.equal((await changed.json()).mustChangePassword, false)
assert.equal((await stale.request('me')).status, 401, 'pre-rotation cookie rejected')
assert.equal((await other.request('me')).status, 401, 'second browser session revoked')

const times = []
const requestTimes = []
for (let attempt = 0; attempt < 35; attempt++) {
  const started = performance.now()
  const response = await browser.request('me')
  assert.equal(response.status, 200)
  const payload = await response.json()
  assert.equal(payload.mustChangePassword, false)
  const measurement = response.headers.get('server-timing')?.match(/(?:^|,\s*)session-db;dur=([\d.]+)/)
  assert(measurement, 'Development timing for the session database query')
  if (attempt >= 5) {
    times.push(Number(measurement[1]))
    requestTimes.push(performance.now() - started)
  }
}
function summary(values) {
  values.sort((a, b) => a - b)
  return {
    n: values.length,
    p50: Number(values[Math.ceil(values.length * 0.50) - 1].toFixed(2)),
    p95: Number(values[Math.ceil(values.length * 0.95) - 1].toFixed(2)),
  }
}
console.log('Warm PostgreSQL lookup (ms):', summary(times))
console.log('End-to-end GET /auth/me (ms):', summary(requestTimes))

const beforeLogout = new Browser(browser.cookies)
assert.equal((await browser.request('logout', 'POST')).status, 403)
assert.equal((await browser.request('logout', 'POST', undefined, await browser.csrf())).status, 204)
assert.equal((await beforeLogout.request('me')).status, 401, 'logged-out cookie rejected')
assert.equal((await browser.request('me')).status, 401)
if (process.env.AUTH_TEST_DB_TOOL) {
  function control(action) {
    execFileSync(process.env.AUTH_TEST_DOTNET, ['run', '--file', process.env.AUTH_TEST_DB_TOOL, '--', action])
  }
  await browser.login(newPassword)
  control('expire-idle')
  assert.equal((await browser.request('me')).status, 401, 'idle timeout rejects prior cookie')
  await browser.login(newPassword)
  control('expire-absolute')
  assert.equal((await browser.request('me')).status, 401, 'absolute timeout rejects prior cookie')
  await browser.login(newPassword)
  control('disable')
  assert.equal((await browser.request('me')).status, 401, 'disabled account rejected on next request')
  control('enable')
  assert.equal((await browser.request('me')).status, 401, 'enabling does not restore a revoked session')
}

for (let attempt = 0; attempt < 5; attempt++) {
  await browser.login('not-the-fixture-password', 401)
}
await browser.login(newPassword, 401)
console.log('Passed anonymous, CSRF, temporary session, rotation, revocation, logout and account lock checks.')
if (process.env.AUTH_TEST_DB_TOOL) console.log('Passed idle expiry, absolute expiry and disabled account rejection.')
