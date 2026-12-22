'use strict'
const {randomUUID} = require('node:crypto')
const MAX_WORKS = 8, MAX_BYTES = 20 * 1024 * 1024
const prefix = 'data:image/png;base64,'

// Keep the gallery in this room's process. Polling only carries a revision and count.
module.exports = function makeGallery() {
  const works = new Map()
  let version = 0, bytes = 0
  function summary() {
    return {version, count: works.size}
  }
  function list() {
    return {...summary(), items: [...works.values()].reverse().map(w => w.meta)}
  }
  function handle(peer, data, room, labels) {
    const work = works.get(data.id)
    if (data.action === 'list') return list()
    if (data.action === 'read') {
      if (!work) throw Error('这幅作品已撤下')
      return {image: prefix + work.png.toString('base64')}
    }
    if (!peer.local || peer.id !== room.owner) throw Error('仅房主可以发布或撤下作品')
    if (data.action === 'withdraw') {
      if (!work) throw Error('这幅作品已撤下')
      works.delete(data.id)
      bytes -= work.png.length
    } else if (data.action === 'publish') {
      if (works.size >= MAX_WORKS) throw Error('画廊已有 8 幅作品，请先保存并撤下旧作')
      const {image, artists} = data
      if (!Array.isArray(artists) || !artists.length || artists.length > 16 ||
          !artists.every(name => Object.values(labels).includes(name))) throw Error('请检查合绘署名')
      if (typeof image !== 'string' || !image.startsWith(prefix) || image.length > 7 * 1024 * 1024)
        throw Error('请使用画室生成的 PNG 快照')
      const png = Buffer.from(image.slice(prefix.length), 'base64')
      if (png.length < 45 || png.toString('hex',0,8) !== '89504e470d0a1a0a' ||
          png.toString('ascii',12,16) !== 'IHDR' || png.readUInt32BE(16) !== 1440 ||
          png.readUInt32BE(20) !== 900 || png.toString('ascii',png.length-8,png.length-4) !== 'IEND')
        throw Error('画布快照格式不正确')
      if (bytes + png.length > MAX_BYTES) throw Error('画廊空间不足，请先保存并撤下旧作')
      const name = String(data.name || '').trim().slice(0,32) || room.name
      const meta = {id: randomUUID(), time: Date.now(), name, artists: [...new Set(artists)]}
      works.set(meta.id, {meta, png})
      bytes += png.length
    } else throw Error('未知画廊操作')
    version++
    return list()
  }
  return {summary, handle}
}
