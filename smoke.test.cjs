const test = require('node:test')
const assert = require('node:assert/strict')
const version = require('./package.json').version
const qr = require('./invite-qr.cjs')

test('invite matrix', () => {
  const rows = qr('http://192.168.1.2:17837/#tea=ABCDEF012345')
  assert.equal(rows.length, 29)
  assert.ok(rows.every(row => /^[01]{29}$/.test(row)))
})

test('LAN home, assets, closed sharing and drawing recovery', async t => {
  const ip = '127.0.0.1'
  process.env.TEA_PORT = '17958'
  const {make, listen} = require('./lan-server.cjs')
  const server = make(ip)
  await listen(server, ip)
  t.after(() => { server.close(); server.closeAllConnections() })
  const origin = 'http://' + ip + ':' + process.env.TEA_PORT
  const post = async (route, body = {}) => {
    const res = await fetch(origin + route, {
      method: 'POST', headers: {origin, 'Content-Type':'application/json'},
      body: JSON.stringify(body)
    })
    assert.equal(res.status, 200)
    const data = await res.json()
    assert.equal(data.error, undefined)
    return data
  }
  const html = await (await fetch(origin)).text()
  assert.ok(html.includes('v' + version))
  assert.ok(html.includes('src="lan.js"'))
  const assets = [...html.matchAll(/(?:href|src)="([\w.-]+)"/g)].map(m => m[1])
  for (const asset of [...assets, 'spring.png']) {
    const response = await fetch(origin + '/' + asset)
    assert.equal(response.status, 200, asset)
    assert.ok((await response.arrayBuffer()).byteLength > 0, asset)
  }
  assert.equal((await post('/info')).address, '')
  const {ticket, session, room, id} = await post('/join', {nick:'房主'})
  assert.equal(room.owner, id)
  const line = {pts:[1, 2, 3, 4], size:3}
  const result = await post('/poll', {
    ticket, session, seq:1, ack:0, batch:[{kind:'finish', index:0, rev:1, line}]
  })
  assert.ok(!result.reset)
  const restored = await post('/join', {ticket})
  assert.deepEqual(restored.rows[0].layers[0].lines, [line])
})
