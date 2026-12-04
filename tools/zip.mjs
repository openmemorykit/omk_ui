import { crc32, deflateRawSync } from 'node:zlib'

const LOCAL_SIGNATURE = 0x04034b50
const CENTRAL_SIGNATURE = 0x02014b50
const END_SIGNATURE = 0x06054b50
const VERSION_NEEDED = 20
const UNIX_HOST = 3
const HOST_SHIFT = 8
const UNIX_MADE_BY = (UNIX_HOST << HOST_SHIFT) | VERSION_NEEDED
const UTF8_FLAG = 0x0800
const METHOD_STORED = 0
const METHOD_DEFLATED = 8
const DOS_MONTH_SHIFT = 5
const DOS_DATE = (1 << DOS_MONTH_SHIFT) | 1
const DOS_TIME = 0
const REGULAR_FILE_644 = 0o100644
const MODE_SHIFT = 16
const FILE_MODE = (REGULAR_FILE_644 << MODE_SHIFT) >>> 0
const MAX_ENTRIES = 0xffff
const MAX_BYTES = 0xffffffff
const LOCAL_HEADER_SIZE = 30
const CENTRAL_HEADER_SIZE = 46
const END_RECORD_SIZE = 22
const LocalAt = { Signature: 0, VersionNeeded: 4, Flags: 6, Method: 8, Time: 10, Date: 12, Crc: 14, PackedSize: 18, Size: 22, NameLength: 26 }
const CentralAt = { Signature: 0, MadeBy: 4, SharedWithLocal: 6, Mode: 38, LocalOffset: 42 }
const EndAt = { Signature: 0, EntriesOnDisk: 8, Entries: 10, DirectorySize: 12, DirectoryOffset: 16 }

function checkName(name, seen) {
  if (name.length === 0 || name.startsWith('/') || name.split('/').includes('..') || name.includes('\\')) throw new Error(`Invalid entry name: ${name}`)
  if (seen.has(name)) throw new Error(`Duplicate entry name: ${name}`)
  seen.add(name)
}

function compress(data) {
  const deflated = deflateRawSync(data, { level: 9 })
  return deflated.length < data.length ? { method: METHOD_DEFLATED, body: deflated } : { method: METHOD_STORED, body: data }
}

function localHeader(entry, packed, name) {
  const header = Buffer.alloc(LOCAL_HEADER_SIZE)
  header.writeUInt32LE(LOCAL_SIGNATURE, LocalAt.Signature)
  header.writeUInt16LE(VERSION_NEEDED, LocalAt.VersionNeeded)
  header.writeUInt16LE(UTF8_FLAG, LocalAt.Flags)
  header.writeUInt16LE(packed.method, LocalAt.Method)
  header.writeUInt16LE(DOS_TIME, LocalAt.Time)
  header.writeUInt16LE(DOS_DATE, LocalAt.Date)
  header.writeUInt32LE(crc32(entry.data), LocalAt.Crc)
  header.writeUInt32LE(packed.body.length, LocalAt.PackedSize)
  header.writeUInt32LE(entry.data.length, LocalAt.Size)
  header.writeUInt16LE(name.length, LocalAt.NameLength)
  return Buffer.concat([header, name])
}

function centralHeader(local, offset, name) {
  const header = Buffer.alloc(CENTRAL_HEADER_SIZE)
  header.writeUInt32LE(CENTRAL_SIGNATURE, CentralAt.Signature)
  header.writeUInt16LE(UNIX_MADE_BY, CentralAt.MadeBy)
  local.copy(header, CentralAt.SharedWithLocal, LocalAt.VersionNeeded, LOCAL_HEADER_SIZE)
  header.writeUInt32LE(FILE_MODE, CentralAt.Mode)
  header.writeUInt32LE(offset, CentralAt.LocalOffset)
  return Buffer.concat([header, name])
}

export function createZip(entries) {
  if (entries.length > MAX_ENTRIES) throw new Error('Too many entries')
  const seen = new Set()
  const parts = []
  const central = []
  let offset = 0
  for (const entry of entries) {
    checkName(entry.name, seen)
    const name = Buffer.from(entry.name, 'utf8')
    const packed = compress(entry.data)
    const local = localHeader(entry, packed, name)
    central.push(centralHeader(local, offset, name))
    parts.push(local, packed.body)
    offset += local.length + packed.body.length
  }
  const directory = Buffer.concat(central)
  if (offset + directory.length > MAX_BYTES) throw new Error('Archive too large')
  const end = Buffer.alloc(END_RECORD_SIZE)
  end.writeUInt32LE(END_SIGNATURE, EndAt.Signature)
  end.writeUInt16LE(entries.length, EndAt.EntriesOnDisk)
  end.writeUInt16LE(entries.length, EndAt.Entries)
  end.writeUInt32LE(directory.length, EndAt.DirectorySize)
  end.writeUInt32LE(offset, EndAt.DirectoryOffset)
  return Buffer.concat([...parts, directory, end])
}
