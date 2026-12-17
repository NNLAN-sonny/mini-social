import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'

const { AUTH_TEST_URL: base, AUTH_TEST_LOGIN: ownerLogin, AUTH_TEST_PASSWORD: ownerPassword,
  ACCOUNT_TEST_PREFIX: prefix } = process.env
assert(base && ownerLogin?.startsWith('auth-check-') && ownerPassword && /^acct-check-[a-f\d]{32}$/.test(prefix ?? ''))
assert(['127.0.0.1', 'localhost'].includes(new URL(base).hostname))

class Client {
  cookies = new Map()

  async send(path, method = 'GET', body, csrf = false) {
    const headers = { Accept: 'application/json' }
    if (csrf) {
      const response = await this.send('auth/csrf')
      assert.equal(response.status, 200)
      const token = await response.json()
      headers[token.headerName] = token.token
    }
    if (this.cookies.size) headers.Cookie = [...this.cookies].map(([name, value]) => name + '=' + value).join('; ')
    if (body) headers['Content-Type'] = 'application/json'
    const response = await fetch(base + '/api/v1/' + path, {
      method, headers, body: body ? JSON.stringify(body) : undefined,
    })
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(';', 1)[0]
      const boundary = pair.indexOf('=')
      const value = pair.slice(boundary + 1)
      if (value) this.cookies.set(pair.slice(0, boundary), value)
      else this.cookies.delete(pair.slice(0, boundary))
    }
    return response
  }

  async login(loginName, password, expected = 200) {
    const response = await this.send('auth/login', 'POST', { loginName, password }, true)
    assert.equal(response.status, expected)
    return response.json()
  }

  async changePassword(currentPassword, newPassword) {
    const response = await this.send('auth/change-password', 'POST', { currentPassword, newPassword }, true)
    assert.equal(response.status, 200)
    return response.json()
  }
}

const owner = new Client()
const admin = new Client()
const viewer = new Client()
const root = 'admin/users'
const email = role => prefix + '-' + role.toLowerCase() + '@seed.example.invalid'
const newPassword = () => 'Check-' + randomBytes(24).toString('base64url')
const createData = role => ({ role, loginName: email(role), displayName: 'Tài khoản thử ' + role })

assert.equal((await owner.send(root)).status, 401)
await owner.login(ownerLogin, ownerPassword)
const before = await owner.send(root + '?q=' + prefix)
assert.equal(before.status, 200, 'admin can read the account list')
assert.equal((await before.json()).total, 0)
assert.equal((await owner.send(root, 'POST', createData('Viewer'))).status, 403, 'CSRF required')
assert.equal((await owner.send(root, 'POST', { ...createData('Viewer'), role: undefined }, true)).status, 422)
assert.equal((await owner.send(root, 'POST', { ...createData('Viewer'), role: 'Other' }, true)).status, 422)

async function create(role, expectedPassword) {
  const response = await owner.send(root, 'POST', createData(role), true)
  assert.equal(response.status, 201)
  const { account, temporaryPassword, expiresAt } = await response.json()
  assert.equal(account.role, role)
  assert.equal(account.mustChangePassword, true)
  assert(temporaryPassword === expectedPassword, 'Default password matches the requested role')
  assert(Date.parse(expiresAt) > Date.now())
  return account
}
const initialViewer = await create('Viewer', 'viewer@123')
await create('Admin', 'admin@123')
const duplicate = await owner.send(root, 'POST', { ...createData('Viewer'), loginName: email('Viewer').toUpperCase() }, true)
assert.equal(duplicate.status, 409)

const readyAdmin = newPassword()
const readyViewer = newPassword()
assert.equal((await viewer.login(email('Viewer'), 'viewer@123')).mustChangePassword, true)
assert.equal((await admin.login(email('Admin'), 'admin@123')).mustChangePassword, true)
assert.equal((await admin.send(root)).status, 403, 'temporary Admin session cannot manage users')
assert.equal((await admin.changePassword('admin@123', readyAdmin)).role, 'Admin')
assert.equal((await viewer.changePassword('viewer@123', readyViewer)).role, 'Viewer')
assert.equal((await viewer.send(root)).status, 403)
assert.equal((await viewer.send(root, 'POST', createData('Admin'), true)).status, 403)

async function currentViewer() {
  const response = await admin.send(root + '?q=' + encodeURIComponent(email('Viewer')))
  assert.equal(response.status, 200)
  const list = await response.json()
  assert.equal(list.total, 1)
  const current = list.items[0]
  assert(!('temporaryPassword' in current) && !('passwordHash' in current))
  return current
}

let current = await currentViewer()
const target = root + '/' + current.id
assert.equal((await admin.send(target, 'PATCH', { displayName: 'Tên mới', role: 'Admin', rowVersion: current.rowVersion }, true)).status, 422)
assert.equal((await admin.send(target, 'PATCH', { displayName: 'Tên mới', rowVersion: initialViewer.rowVersion }, true)).status, 409)
const renamed = await admin.send(target, 'PATCH', { displayName: 'Tên mới', rowVersion: current.rowVersion }, true)
assert.equal(renamed.status, 200)
current = await renamed.json()
assert.equal(current.displayName, 'Tên mới')

const disabled = await admin.send(target + '/disable', 'POST', { rowVersion: current.rowVersion }, true)
assert.equal(disabled.status, 200)
current = await disabled.json()
assert.equal(current.isActive, false)
assert.equal((await viewer.send('auth/me')).status, 401)
const disabledList = await admin.send(root + '?state=disabled&q=' + prefix)
assert.equal((await disabledList.json()).total, 1)
assert.equal((await admin.send(target + '/enable', 'POST', { rowVersion: 'invalid' }, true)).status, 422)
const enabled = await admin.send(target + '/enable', 'POST', { rowVersion: current.rowVersion }, true)
assert.equal(enabled.status, 200)
assert.equal((await enabled.json()).isActive, true)
assert.equal((await viewer.send('auth/me')).status, 401, 'enabling must not resurrect the old cookie')
await viewer.login(email('Viewer'), readyViewer)

current = await currentViewer()
const reset = await admin.send(target + '/reset-password', 'POST', { rowVersion: current.rowVersion }, true)
assert.equal(reset.status, 200)
const resetResult = await reset.json()
assert(resetResult.temporaryPassword.length >= 12 && resetResult.temporaryPassword !== 'viewer@123')
assert.equal((await viewer.send('auth/me')).status, 401, 'reset invalidates the previous session')
assert.equal((await admin.send(target + '/reset-password', 'POST', { rowVersion: current.rowVersion }, true)).status, 409)
await viewer.login(email('Viewer'), readyViewer, 401)
assert.equal((await viewer.login(email('Viewer'), resetResult.temporaryPassword)).mustChangePassword, true)

const admins = await owner.send(root + '?q=' + encodeURIComponent(email('Admin')))
const createdAdmin = (await admins.json()).items[0]
const disablePath = root + '/' + createdAdmin.id + '/disable'
const [first, second] = await Promise.all([
  owner.send(disablePath, 'POST', { rowVersion: createdAdmin.rowVersion }, true),
  owner.send(disablePath, 'POST', { rowVersion: createdAdmin.rowVersion }, true),
])
assert.deepEqual([first.status, second.status].sort(), [200, 409], 'concurrent changes cannot reuse the same version')
assert.equal((await admin.send('auth/me')).status, 401)

console.log('Passed account listing, roles, default passwords, permissions, CSRF, uniqueness, version checks, disable/enable, password reset and concurrent writes.')
