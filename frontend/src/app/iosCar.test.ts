import { expect, it } from 'vitest'

import carJson from '../../../ios/OdoLog/Resources/car.json?raw'
import { iosCar } from '@/app/iosCar'

it('iOS 앱의 차 치수·이름 목록·빛 계산이 웹과 같다. 다르면 frontend 에서 node tools/ios-car.mjs', () => {
  expect(JSON.parse(carJson)).toEqual(JSON.parse(JSON.stringify(iosCar())))
})
