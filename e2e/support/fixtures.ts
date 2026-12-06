import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib'
import { deflateSync } from 'node:zlib'

export const PAGE_HEIGHT_PT = 792

export interface TestFieldRect {
  xPt: number
  yTopPt: number
  widthPt: number
  heightPt: number
}

export const FIRST_NAME_RECT: TestFieldRect = { xPt: 72, yTopPt: 100, widthPt: 200, heightPt: 24 }
export const NOTES_RECT: TestFieldRect = { xPt: 72, yTopPt: 140, widthPt: 200, heightPt: 24 }
export const AGREE_RECT: TestFieldRect = { xPt: 72, yTopPt: 200, widthPt: 16, heightPt: 16 }
export const EMAIL_RECT: TestFieldRect = { xPt: 72, yTopPt: 100, widthPt: 200, heightPt: 24 }

function bottomLeftY(rect: TestFieldRect): number {
  return PAGE_HEIGHT_PT - rect.yTopPt - rect.heightPt
}

export async function createFormPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const form = doc.getForm()
  const pages = [1, 2, 3].map((number) => {
    const page = doc.addPage([612, PAGE_HEIGHT_PT])
    page.drawText(`ORIG-PAGE-${number}`, { x: 72, y: 740, size: 18, font })
    return page
  })

  const place = (rect: TestFieldRect) => ({
    x: rect.xPt,
    y: bottomLeftY(rect),
    width: rect.widthPt,
    height: rect.heightPt
  })

  form.createTextField('FirstName').addToPage(pages[0]!, place(FIRST_NAME_RECT))
  form.createTextField('Notes').addToPage(pages[0]!, place(NOTES_RECT))
  form.createCheckBox('Agree').addToPage(pages[0]!, place(AGREE_RECT))
  form.createTextField('Email').addToPage(pages[1]!, place(EMAIL_RECT))
  return doc.save()
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, checksum])
}

export function createPng(width: number, height: number): Buffer {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 2, 0, 0, 0], 8)
  const rows = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 3 + 1)
    for (let x = 0; x < width; x += 1) {
      rows.set([40 + (x * 200) / width, 90, 220 - (y * 150) / height], rowStart + 1 + x * 3)
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0))
  ])
}
