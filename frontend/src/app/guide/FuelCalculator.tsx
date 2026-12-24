import { useState } from 'react'

import { Input } from '@/shared/ui/base/input'
import { Card, CardContent } from '@/shared/ui/base/card'
import { Field } from '@/shared/ui/form/field'

/** 가입 없이 쓰는 연비 계산. 가득 → 가득 한 구간. 앱의 구간 규칙(이상값 제외 등)은 쓰지 않는 단순 나눗셈 */
export function FuelCalculator() {
  const [distance, setDistance] = useState('')
  const [liters, setLiters] = useState('')
  const [price, setPrice] = useState('')

  const km = Number(distance)
  const l = Number(liters)
  const efficiency = km > 0 && l > 0 ? km / l : null
  const costPerKm = efficiency !== null && Number(price) > 0 ? Number(price) / efficiency : null
  const number = (value: number, digits: number) =>
    value.toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: digits })

  return (
    <Card>
      <CardContent className="flex flex-col gap-6">
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="달린 거리 (km)" htmlFor="calc-distance">
            <Input id="calc-distance" type="number" min={0} step={1} placeholder="500" value={distance} onChange={(event) => setDistance(event.target.value)} />
          </Field>
          <Field label="넣은 양 (L)" htmlFor="calc-liters">
            <Input id="calc-liters" type="number" min={0} step={0.01} placeholder="40" value={liters} onChange={(event) => setLiters(event.target.value)} />
          </Field>
          <Field label="1L 가격 (원, 선택)" htmlFor="calc-price">
            <Input id="calc-price" type="number" min={0} step={1} placeholder="1650" value={price} onChange={(event) => setPrice(event.target.value)} />
          </Field>
        </div>

        <output htmlFor="calc-distance calc-liters calc-price" className="flex flex-col gap-1 border-t border-border pt-6">
          <span className="text-caption text-muted-foreground">연비</span>
          <span className="text-headline text-strong tabular-nums">{efficiency === null ? '—' : `${number(efficiency, 1)} km/L`}</span>
          <span className="text-body text-muted-foreground">
            {efficiency === null
              ? '달린 거리와 넣은 양을 적으면 바로 나옵니다.'
              : costPerKm === null
                ? '1L 가격도 적으면 1km당 기름값이 나옵니다.'
                : `1km를 달리는 데 약 ${number(costPerKm, 0)}원이 듭니다.`}
          </span>
        </output>
      </CardContent>
    </Card>
  )
}
