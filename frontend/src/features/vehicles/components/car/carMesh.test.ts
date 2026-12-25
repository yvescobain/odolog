import { describe, expect, it } from 'vitest'

import { BODY_TYPES } from '@/features/vehicles/api/types'
import { buildCar, MATERIAL, profile } from '@/features/vehicles/components/car/carMesh'
import { CAR_SHAPES } from '@/features/vehicles/components/car/carShapes'

describe('차 그물', () => {
  it.each(BODY_TYPES)('%s: 숫자가 온전하고 치수 안에 있으며 차체의 면이 바깥을 본다', (bodyType) => {
    const car = CAR_SHAPES[bodyType]
    const meshes = buildCar(car)

    for (const { positions, normals, params, indices } of meshes.values()) {
      expect(positions.every(Number.isFinite)).toBe(true)
      expect(normals.every(Number.isFinite)).toBe(true)
      expect(normals.length).toBe(positions.length)
      expect(params.length).toBe(positions.length)
      expect(indices.reduce((most, index) => Math.max(most, index), 0)).toBeLessThan(positions.length / 3)
    }

    const body = meshes.get(MATERIAL.BODY)!
    const cabin = meshes.get(MATERIAL.CABIN)!
    const size = (mesh: typeof body, axis: number) =>
      mesh.positions.reduce((most, value, i) => (i % 3 === axis ? Math.max(most, Math.abs(value)) : most), 0)
    expect(size(body, 0)).toBeLessThanOrEqual(car.length / 2)
    expect(size(body, 2)).toBeLessThan(car.width / 2 + 0.06)
    expect(size(cabin, 1)).toBeCloseTo(car.cabin.height, 1)

    // 뒤집힌 면이 있으면 차체 안쪽이 보여 검은 얼룩이 됨
    let outward = 0
    for (let i = 0; i < body.positions.length; i += 3) {
      const centerY = 0.6
      const dot =
        body.positions[i] * body.normals[i] * 0.2 +
        (body.positions[i + 1] - centerY) * body.normals[i + 1] +
        body.positions[i + 2] * body.normals[i + 2]
      if (dot > 0) outward++
    }
    expect(outward / (body.positions.length / 3)).toBeGreaterThan(0.95)
  })

  it('바퀴는 바닥에 닿고 차 길이 안에 있다', () => {
    for (const bodyType of BODY_TYPES) {
      const car = CAR_SHAPES[bodyType]
      const lowest = buildCar(car).get(MATERIAL.TIRE)!.positions.reduce((least, v, i) => (i % 3 === 1 ? Math.min(least, v) : least), 1)
      expect(lowest, bodyType).toBeCloseTo(0, 3)
      for (const x of car.wheels) expect(Math.abs(x) + car.archRadius, bodyType).toBeLessThan(car.length / 2)
    }
  })

  it('윤곽선은 점을 지나고 점 사이에서 넘치지 않는다', () => {
    const line = profile([[0, 1], [1, 2], [2, 2], [3, 0]])
    expect([0, 1, 2, 3].map(line)).toEqual([1, 2, 2, 0])
    expect(line(-5)).toBe(1)
    for (let x = 0; x <= 3; x += 0.05) {
      expect(line(x)).toBeLessThanOrEqual(2 + 1e-9)
      expect(line(x)).toBeGreaterThanOrEqual(-1e-9)
    }
  })
})
