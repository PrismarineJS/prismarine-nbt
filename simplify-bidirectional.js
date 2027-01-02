'use strict'

const NBT_META = Symbol.for('prismarine-nbt.meta')

class NbtByte extends Number {
  get nbtType () { return 'byte' }
}

class NbtShort extends Number {
  get nbtType () { return 'short' }
}

class NbtInt extends Number {
  get nbtType () { return 'int' }
}

class NbtFloat extends Number {
  get nbtType () { return 'float' }
}

class NbtDouble extends Number {
  get nbtType () { return 'double' }
}

class NbtLong extends Array {
  static get [Symbol.species] () { return Array }

  constructor (high = 0, low = 0) {
    super()
    if (Array.isArray(high)) {
      this.push(high[0] | 0, high[1] | 0)
    } else {
      this.push(high | 0, low | 0)
    }
  }

  get nbtType () { return 'long' }
}

class NbtByteArray extends Array {
  static get [Symbol.species] () { return Array }

  constructor (values = []) {
    super()
    if (typeof values === 'number') {
      this.length = values
    } else {
      for (const v of values) this.push(v)
    }
  }

  get nbtType () { return 'byteArray' }
}

class NbtShortArray extends Array {
  static get [Symbol.species] () { return Array }

  constructor (values = []) {
    super()
    if (typeof values === 'number') {
      this.length = values
    } else {
      for (const v of values) this.push(v)
    }
  }

  get nbtType () { return 'shortArray' }
}

class NbtIntArray extends Array {
  static get [Symbol.species] () { return Array }

  constructor (values = []) {
    super()
    if (typeof values === 'number') {
      this.length = values
    } else {
      for (const v of values) this.push(v)
    }
  }

  get nbtType () { return 'intArray' }
}

class NbtLongArray extends Array {
  static get [Symbol.species] () { return Array }

  constructor (values = []) {
    super()
    if (typeof values === 'number') {
      this.length = values
    } else {
      for (const pair of values) {
        this.push(Array.isArray(pair) ? [pair[0] | 0, pair[1] | 0] : pair)
      }
    }
  }

  get nbtType () { return 'longArray' }
}

class NbtList extends Array {
  static get [Symbol.species] () { return Array }

  constructor (elemType = 'end', values = []) {
    super()
    Object.defineProperty(this, 'elemType', {
      value: elemType,
      enumerable: false,
      writable: true,
      configurable: true
    })
    for (const v of values) this.push(v)
  }

  get nbtType () { return 'list' }
}

function attachMeta (target, meta) {
  Object.defineProperty(target, NBT_META, {
    value: meta,
    enumerable: false,
    writable: true,
    configurable: true
  })
  return target
}

function buildSchema (value, type) {
  if (type === 'compound') {
    const fields = {}
    for (const key of Object.keys(value)) {
      fields[key] = buildSchema(value[key].value, value[key].type)
    }
    return { type: 'compound', fields }
  }
  if (type === 'list') {
    let elemSchema = null
    if (value.value.length > 0) {
      elemSchema = buildSchema(value.value[0], value.type)
    }
    return { type: 'list', elemType: value.type, elemSchema }
  }
  if (type === 'long') {
    return { type: 'long', isBigInt: typeof value === 'bigint' }
  }
  return { type }
}

function simplifyBidirectional (data) {
  function transform (value, type, rootName) {
    if (type === 'compound') {
      const out = {}
      const fields = {}
      for (const key of Object.keys(value)) {
        const child = value[key]
        fields[key] = buildSchema(child.value, child.type)
        out[key] = transform(child.value, child.type)
      }
      const meta = { type: 'compound', fields }
      if (rootName !== undefined) meta.name = rootName
      return attachMeta(out, meta)
    }

    if (type === 'list') {
      const elemType = value.type
      const elemSchema = value.value.length > 0
        ? buildSchema(value.value[0], elemType)
        : null
      const arr = value.value.map(v => transform(v, elemType))
      return attachMeta(arr, { type: 'list', elemType, elemSchema })
    }

    if (type === 'long') {
      return Array.isArray(value)
        ? attachMeta([value[0], value[1]], { type: 'long' })
        : value
    }

    if (type === 'byteArray' || type === 'shortArray' || type === 'intArray') {
      return attachMeta(Array.from(value), { type })
    }

    if (type === 'longArray') {
      return attachMeta(
        value.map(entry => Array.isArray(entry) ? attachMeta([entry[0], entry[1]], { type: 'long' }) : entry),
        { type: 'longArray' }
      )
    }

    return value
  }

  return transform(data.value, data.type, data.name)
}

const NUMERIC_TAG_TYPES = new Set(['byte', 'short', 'int', 'float', 'double'])

function bigIntToPair (bi) {
  const unsigned = BigInt.asUintN(64, bi)
  const high = Number((unsigned >> 32n) & 0xffffffffn) | 0
  const low = Number(unsigned & 0xffffffffn) | 0
  return [high, low]
}

function pairToBigInt (pair) {
  const hi = BigInt(pair[0] | 0)
  const lo = BigInt(pair[1] >>> 0)
  return BigInt.asIntN(64, (hi << 32n) | lo)
}

function unwrapTag (val, schema, useBigIntLongs = false) {
  if (val instanceof NbtByte || val instanceof NbtShort || val instanceof NbtInt ||
      val instanceof NbtFloat || val instanceof NbtDouble) {
    return { type: val.nbtType, value: val.valueOf() }
  }

  if (val instanceof NbtLong) {
    const pair = [val[0] | 0, val[1] | 0]
    return { type: 'long', value: useBigIntLongs ? pairToBigInt(pair) : pair }
  }

  if (val instanceof NbtByteArray) {
    return { type: 'byteArray', value: Array.from(val) }
  }

  if (val instanceof NbtShortArray) {
    return { type: 'shortArray', value: Array.from(val) }
  }

  if (val instanceof NbtIntArray) {
    return { type: 'intArray', value: Array.from(val) }
  }

  if (val instanceof NbtLongArray) {
    return {
      type: 'longArray',
      value: Array.from(val, entry => typeof entry === 'bigint' ? bigIntToPair(entry) : [entry[0] | 0, entry[1] | 0])
    }
  }

  if (val instanceof NbtList) {
    const declaredType = val.elemType && val.elemType !== 'end' ? val.elemType : null
    if (val.length === 0) {
      return { type: 'list', value: { type: declaredType || 'end', value: [] } }
    }
    const elemSchema = declaredType ? { type: declaredType } : null
    const first = unwrapTag(val[0], elemSchema, useBigIntLongs)
    return {
      type: 'list',
      value: {
        type: first.type,
        value: Array.from(val, item => unwrapTag(item, elemSchema, useBigIntLongs).value)
      }
    }
  }

  const meta = (val !== null && typeof val === 'object') ? val[NBT_META] : null
  const effectiveSchema = meta || schema || null

  if (typeof val === 'bigint') {
    const keepBigInt = useBigIntLongs || Boolean(effectiveSchema && effectiveSchema.isBigInt)
    return { type: 'long', value: keepBigInt ? val : bigIntToPair(val) }
  }

  if (Buffer.isBuffer(val) || val instanceof Int8Array || val instanceof Uint8Array) {
    return { type: 'byteArray', value: Array.from(val, b => (b << 24) >> 24) }
  }

  if (val instanceof Int32Array) {
    return { type: 'intArray', value: Array.from(val) }
  }

  if (typeof BigInt64Array !== 'undefined' && val instanceof BigInt64Array) {
    return {
      type: 'longArray',
      value: Array.from(val, bi => bigIntToPair(bi))
    }
  }

  if (typeof val === 'number') {
    if (effectiveSchema && NUMERIC_TAG_TYPES.has(effectiveSchema.type)) {
      return { type: effectiveSchema.type, value: val }
    }
    return {
      type: Number.isInteger(val) && val >= -2147483648 && val <= 2147483647 ? 'int' : 'double',
      value: val
    }
  }

  if (typeof val === 'string') {
    return { type: 'string', value: val }
  }

  if (typeof val === 'boolean') {
    if (effectiveSchema && effectiveSchema.type === 'bool') {
      return { type: 'bool', value: val }
    }
    return { type: 'byte', value: val ? 1 : 0 }
  }

  if (Array.isArray(val)) {
    if (effectiveSchema) {
      if (effectiveSchema.type === 'long' && val.length === 2 &&
          typeof val[0] === 'number' && typeof val[1] === 'number') {
        return {
          type: 'long',
          value: useBigIntLongs ? pairToBigInt(val) : [val[0], val[1]]
        }
      }
      if (effectiveSchema.type === 'byteArray' || effectiveSchema.type === 'shortArray' || effectiveSchema.type === 'intArray') {
        return { type: effectiveSchema.type, value: Array.from(val) }
      }
      if (effectiveSchema.type === 'longArray') {
        return {
          type: 'longArray',
          value: val.map(entry => typeof entry === 'bigint' ? bigIntToPair(entry) : [entry[0], entry[1]])
        }
      }
      if (effectiveSchema.type === 'list') {
        if (val.length === 0) {
          return {
            type: 'list',
            value: {
              type: effectiveSchema.elemType || 'end',
              value: []
            }
          }
        }
        const firstElem = unwrapTag(val[0], effectiveSchema.elemSchema, useBigIntLongs)
        const elemType = firstElem.type
        const elemSchema = (effectiveSchema.elemSchema && effectiveSchema.elemSchema.type === elemType)
          ? effectiveSchema.elemSchema
          : null
        return {
          type: 'list',
          value: {
            type: elemType,
            value: val.map(item => unwrapTag(item, elemSchema, useBigIntLongs).value)
          }
        }
      }
    }

    if (val.length === 0) {
      return { type: 'list', value: { type: 'end', value: [] } }
    }
    const first = unwrapTag(val[0], null, useBigIntLongs)
    return {
      type: 'list',
      value: {
        type: first.type,
        value: val.map(item => unwrapTag(item, null, useBigIntLongs).value)
      }
    }
  }

  if (val !== null && typeof val === 'object') {
    const fieldsSchema = (effectiveSchema && effectiveSchema.type === 'compound' && effectiveSchema.fields)
      ? effectiveSchema.fields
      : {}
    const compoundVal = {}
    for (const key of Object.keys(val)) {
      if (val[key] === undefined) continue
      compoundVal[key] = unwrapTag(val[key], fieldsSchema[key] || null, useBigIntLongs)
    }
    return { type: 'compound', value: compoundVal }
  }

  throw new TypeError(`Unsupported simplified NBT value: ${String(val)}`)
}

function unsimplify (simplified, name, format) {
  const meta = (simplified !== null && typeof simplified === 'object') ? simplified[NBT_META] : null
  const rootName = name !== undefined ? name : (meta && meta.name !== undefined ? meta.name : '')
  const useBigIntLongs = format === 'littleVarint'
  const tag = unwrapTag(simplified, meta, useBigIntLongs)
  return {
    name: rootName,
    type: tag.type,
    value: tag.value
  }
}

module.exports = {
  NBT_META,
  simplifyBidirectional,
  unsimplify,
  NbtByte,
  NbtShort,
  NbtInt,
  NbtFloat,
  NbtDouble,
  NbtLong,
  NbtByteArray,
  NbtShortArray,
  NbtIntArray,
  NbtLongArray,
  NbtList
}
