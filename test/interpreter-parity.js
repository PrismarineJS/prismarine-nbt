/* eslint-env mocha */

const assert = require('node:assert/strict')
const { ProtoDef } = require('protodef')
const nbt = require('../nbt')

describe('NBT interpreter parity', () => {
  const value = nbt.comp({
    greeting: nbt.string('Minecraft'),
    nested: nbt.comp({
      offset: nbt.int(-150),
      labels: nbt.list({ type: 'string', value: ['oak', 'birch'] })
    })
  }, 'Root')

  for (const format of ['big', 'little', 'littleVarint']) {
    it(`round-trips a named compound through a validating ${format} interpreter`, () => {
      const interpreter = new ProtoDef(true)
      nbt.addTypesToInterpreter(format, interpreter)

      const encoded = nbt.writeUncompressed(value, format)
      assert.deepStrictEqual(interpreter.createPacketBuffer('nbt', value), encoded)
      assert.deepStrictEqual(interpreter.parsePacketBuffer('nbt', encoded).data, nbt.parseUncompressed(encoded, format))
    })
  }
})
