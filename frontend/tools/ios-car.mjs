// 차 그림의 값을 iOS 앱으로 옮김. 치수·이름 목록·셰이더를 고친 뒤 실행: node tools/ios-car.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const { module } = await runnerImport(`${root}src/app/iosCar.ts`, {
  root,
  configFile: false,
  logLevel: 'error',
  resolve: { alias: { '@': `${root}src` } },
})
const out = fileURLToPath(new URL('../../ios/OdoLog/Resources/car.json', import.meta.url))
mkdirSync(fileURLToPath(new URL('.', new URL('../../ios/OdoLog/Resources/car.json', import.meta.url))), { recursive: true })
writeFileSync(out, `${JSON.stringify(module.iosCar(), null, 1)}\n`)
console.log(out)
