/* eslint-env mocha */

'use strict'

const assert = require('assert')
const fs = require('fs')
const nbt = require('../nbt')

describe('nbt.simplifyBidirectional and nbt.unsimplify', function () {
  it('matches nbt.simplify property access and deep equality while round-tripping bigtest losslessly', function () {
    const bigtest = require('../sample/bigtest')
    const oneWay = nbt.simplify(bigtest)
    const twoWay = nbt.simplifyBidirectional(bigtest)

    assert.deepStrictEqual(twoWay, oneWay)
    assert.strictEqual(twoWay.stringTest, 'HELLO WORLD THIS IS A TEST STRING ÅÄÖ!')
    assert.strictEqual(twoWay.shortTest, 32767)
    assert.strictEqual(twoWay['nested compound test'].ham.name, 'Hampus')

    const restored = nbt.unsimplify(twoWay)
    assert.deepStrictEqual(restored, bigtest)

    const encoded = nbt.writeUncompressed(restored)
    const expectedBytes = fs.readFileSync('sample/bigtest.nbt')
    assert.ok(encoded.equals(expectedBytes))
  })

  it('preserves original tag types across in-place mutations, deletions, and list edits', function () {
    const bigtest = require('../sample/bigtest')
    const view = nbt.simplifyBidirectional(bigtest)

    view.shortTest = 42
    view.floatTest = 0.25
    view.stringTest = 'Updated string'
    view['nested compound test'].ham.value = 1.5
    view['listTest (long)'].push([0, 99])
    view['listTest (compound)'].push({ name: 'created tag #2', 'created-on': [294, 1371973005] })
    const byteArrayKey = Object.keys(view).find(k => k.startsWith('byteArrayTest'))
    view[byteArrayKey][0] = 77
    delete view.doubleTest

    const restored = nbt.unsimplify(view)
    assert.strictEqual(restored.name, 'Level')
    assert.deepStrictEqual(restored.value.shortTest, { type: 'short', value: 42 })
    assert.deepStrictEqual(restored.value.floatTest, { type: 'float', value: 0.25 })
    assert.deepStrictEqual(restored.value.stringTest, { type: 'string', value: 'Updated string' })
    assert.deepStrictEqual(restored.value['nested compound test'].value.ham.value.value, { type: 'float', value: 1.5 })
    assert.strictEqual(restored.value['listTest (long)'].value.type, 'long')
    assert.strictEqual(restored.value['listTest (long)'].value.value.length, 6)
    assert.strictEqual(restored.value['listTest (compound)'].value.value.length, 3)
    assert.strictEqual(restored.value[byteArrayKey].type, 'byteArray')
    assert.strictEqual(restored.value[byteArrayKey].value[0], 77)
    assert.strictEqual(restored.value.doubleTest, undefined)

    const buf = nbt.writeUncompressed(restored)
    const roundTripped = nbt.parseUncompressed(buf)
    assert.deepEqual(roundTripped, restored)
    assert.ok(nbt.writeUncompressed(roundTripped).equals(buf))
  })

  it('supports typed Number/Array subclasses and inferred JS primitives across big, little, and littleVarint', function () {
    const root = nbt.simplifyBidirectional(nbt.comp({
      existingShort: nbt.short(10)
    }, 'Player'))

    root.health = new nbt.NbtFloat(19.5)
    root.foodLevel = new nbt.NbtByte(20)
    root.xpSeed = new nbt.NbtLong(1, 2)
    root.uuidInts = new nbt.NbtIntArray([11, 22, 33, 44])
    root.rawBytes = new nbt.NbtByteArray([1, 2, 3])
    root.longChunks = new nbt.NbtLongArray([[0, 7], [0, 8]])
    root.emptyShortList = new nbt.NbtList('short', [])
    root.inferredCount = 123
    root.inferredRatio = 3.5
    root.inferredName = 'Steve'
    root.inferredFlag = true
    root.inferredBigLong = 0x0000000100000002n

    const restored = nbt.unsimplify(root)
    assert.strictEqual(restored.name, 'Player')
    assert.deepStrictEqual(restored.value.existingShort, { type: 'short', value: 10 })
    assert.deepStrictEqual(restored.value.health, { type: 'float', value: 19.5 })
    assert.deepStrictEqual(restored.value.foodLevel, { type: 'byte', value: 20 })
    assert.deepStrictEqual(restored.value.xpSeed, { type: 'long', value: [1, 2] })
    assert.deepStrictEqual(restored.value.uuidInts, { type: 'intArray', value: [11, 22, 33, 44] })
    assert.deepStrictEqual(restored.value.rawBytes, { type: 'byteArray', value: [1, 2, 3] })
    assert.deepStrictEqual(restored.value.longChunks, { type: 'longArray', value: [[0, 7], [0, 8]] })
    assert.deepStrictEqual(restored.value.emptyShortList, { type: 'list', value: { type: 'short', value: [] } })
    assert.deepStrictEqual(restored.value.inferredCount, { type: 'int', value: 123 })
    assert.deepStrictEqual(restored.value.inferredRatio, { type: 'double', value: 3.5 })
    assert.deepStrictEqual(restored.value.inferredName, { type: 'string', value: 'Steve' })
    assert.deepStrictEqual(restored.value.inferredFlag, { type: 'byte', value: 1 })
    assert.deepStrictEqual(restored.value.inferredBigLong, { type: 'long', value: [1, 2] })

    for (const fmt of ['big', 'little']) {
      const buf = nbt.writeUncompressed(restored, fmt)
      const parsed = nbt.parseUncompressed(buf, fmt)
      assert.deepEqual(parsed, restored)
      assert.ok(nbt.writeUncompressed(parsed, fmt).equals(buf))
    }

    const restoredVarint = nbt.unsimplify(root, undefined, 'littleVarint')
    const varintBuf = nbt.writeUncompressed(restoredVarint, 'littleVarint')
    const parsedVarint = nbt.parseUncompressed(varintBuf, 'littleVarint')
    assert.deepEqual(parsedVarint, restoredVarint)
    assert.ok(nbt.writeUncompressed(parsedVarint, 'littleVarint').equals(varintBuf))
  })
})
