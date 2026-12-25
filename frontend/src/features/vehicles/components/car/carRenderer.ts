import type { BodyType } from '@/features/vehicles/api/types'
import { buildCar, MATERIAL, profile } from '@/features/vehicles/components/car/carMesh'
import { FRAGMENT_SHADER, VERTEX_SHADER } from '@/features/vehicles/components/car/carShader'
import { CAR_SHAPES } from '@/features/vehicles/components/car/carShapes'
import type { CarShape } from '@/features/vehicles/components/car/carShapes'

export interface CarLook {
  bodyType: BodyType
  /** 차체 색 '#rrggbb' */
  paint: string
  dark: boolean
}

export interface CarRenderer {
  update: (look: CarLook) => void
  destroy: () => void
}

interface Part {
  material: number
  vertices: WebGLVertexArrayObject
  count: number
}

const START_YAW = 0.7
/** 카메라가 내려다보는 각, 보는 높이, 화각의 반(라디안) */
const PITCH = 0.135
const HALF_VIEW = 0.17
/** 한 번 누를 때 도는 각. 끌 때는 1px 마다 */
const KEY_STEP = 0.3
const DRAG_STEP = 0.0095

/**
 * 차 그림. 바뀐 것이 있을 때만 한 번 그림. 가만히 있으면 GPU 를 쓰지 않음
 * WebGL2 가 없으면 null. 화면은 그림 없이 그대로
 */
export function createCarRenderer(host: HTMLElement, first: CarLook): CarRenderer | null {
  // 캔버스를 여기서 만듦. 정리할 때 GPU 자리를 돌려주면 그 캔버스는 다시 못 씀
  const canvas = document.createElement('canvas')
  canvas.className = 'block size-full'
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true })
  if (!context) return null
  const gl = context
  host.append(canvas)

  let look = first
  let yaw = START_YAW
  let speed = 0
  let target: number | null = null
  let dragX: number | null = null
  let frame = 0
  let program: WebGLProgram | null = null
  let uniforms = new Map<string, WebGLUniformLocation | null>()
  let parts = new Map<BodyType, Part[]>()
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

  function setUp() {
    program = link(gl)
    uniforms = new Map()
    parts = new Map()
  }

  function at(name: string) {
    if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(program as WebGLProgram, name))
    return uniforms.get(name) ?? null
  }

  function partsOf(bodyType: BodyType) {
    const known = parts.get(bodyType)
    if (known !== undefined) return known
    const made = upload(gl, CAR_SHAPES[bodyType])
    parts.set(bodyType, made)
    return made
  }

  function draw() {
    if (gl.isContextLost() || canvas.clientWidth === 0) return
    // 화소가 촘촘하지 않은 화면은 1.5배로 그려 가는 선이 끊기지 않게
    const ratio = window.devicePixelRatio > 1 ? Math.min(window.devicePixelRatio, 2) : 1.5
    const width = Math.round(canvas.clientWidth * ratio)
    const height = Math.round(canvas.clientHeight * ratio)
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    const car = CAR_SHAPES[look.bodyType]
    const camera = cameraFor(car, yaw, width / height)

    gl.viewport(0, 0, width, height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.DEPTH_TEST)
    gl.useProgram(program)
    gl.uniformMatrix4fv(at('uViewProjection'), false, camera.matrix)
    gl.uniform3fv(at('uEye'), camera.eye)
    gl.uniform3fv(at('uPaint'), linear(look.paint))
    gl.uniform1f(at('uDark'), look.dark ? 1 : 0)
    setShape(car)

    for (const { material, vertices, count } of partsOf(look.bodyType)) {
      // 그림자가 첫 번째. 비쳐 보이는 것은 이것뿐
      const shadow = material === MATERIAL.SHADOW
      if (shadow) {
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      } else {
        gl.disable(gl.BLEND)
      }
      gl.depthMask(!shadow)
      gl.uniform1i(at('uMaterial'), material)
      gl.bindVertexArray(vertices)
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0)
    }
    gl.depthMask(true)
  }

  function setShape(car: CarShape) {
    const { sideGlass, doors } = car
    // 없는 기둥·지붕 유리·짐칸은 차 밖으로
    const [pillar = 9, secondPillar = 9] = sideGlass.pillars
    const [roofFront, roofRear] = car.glassRoof ?? [9, 9]
    const [bedRear, bedFront, bedHalf] = car.bed ?? [-90, -90, 0]
    gl.uniform4f(at('uWheel'), car.wheels[0], car.wheels[1], car.wheelRadius, car.archRadius)
    gl.uniform4f(at('uGlass'), sideGlass.rear, sideGlass.front, sideGlass.bottom, sideGlass.top)
    gl.uniform4f(at('uPillar'), pillar, secondPillar, car.rearGlassBottom, doors.cut)
    gl.uniform4f(at('uDoor'), doors.front, doors.middle, doors.rear ?? doors.middle, doors.handleY)
    gl.uniform4f(at('uLamp'), car.frontLampY, car.rearLampY, car.bedWall === undefined ? 0 : 1, car.bumperY)
    gl.uniform4f(at('uBody'), car.length, car.width, profile(car.bottom)(0) + 0.067, doors.rear === undefined ? 0 : 1)
    gl.uniform3f(at('uRoof'), roofFront, roofRear, car.glassRoof === undefined ? 0 : car.cabin.topHalfWidth - 0.105)
    gl.uniform3f(at('uBed'), bedRear, bedFront, bedHalf)
  }

  function requestDraw() {
    if (frame === 0) frame = requestAnimationFrame(tick)
  }

  function tick() {
    frame = 0
    let moving = false
    if (dragX === null && Math.abs(speed) > 0.0008) {
      yaw += speed
      speed *= 0.86
      moving = true
    }
    if (target !== null) {
      yaw += (target - yaw) * 0.14
      if (Math.abs(target - yaw) < 0.002) {
        yaw = target
        target = null
      } else {
        moving = true
      }
    }
    draw()
    if (moving) requestDraw()
  }

  function onPointerDown(event: PointerEvent) {
    dragX = event.clientX
    speed = 0
    target = null
    host.setPointerCapture(event.pointerId)
  }

  function onPointerMove(event: PointerEvent) {
    if (dragX === null) return
    const turn = (event.clientX - dragX) * DRAG_STEP
    dragX = event.clientX
    yaw += turn
    speed = reducedMotion.matches ? 0 : Math.max(-0.06, Math.min(0.06, turn))
    requestDraw()
  }

  function onPointerEnd() {
    if (dragX === null) return
    dragX = null
    requestDraw()
  }

  function onKeyDown(event: KeyboardEvent) {
    const step = event.key === 'ArrowLeft' ? -KEY_STEP : event.key === 'ArrowRight' ? KEY_STEP : 0
    if (step === 0) return
    event.preventDefault()
    speed = 0
    target = (target ?? yaw) + step
    if (reducedMotion.matches) {
      yaw = target
      target = null
    }
    requestDraw()
  }

  // GPU 가 자리를 거둬 갔다가(절전·탭 많음) 돌려주면 처음부터 다시 올림
  function onContextLost(event: Event) {
    event.preventDefault()
  }
  function onContextRestored() {
    setUp()
    requestDraw()
  }

  const resize = new ResizeObserver(requestDraw)

  host.addEventListener('pointerdown', onPointerDown)
  host.addEventListener('pointermove', onPointerMove)
  host.addEventListener('pointerup', onPointerEnd)
  host.addEventListener('pointercancel', onPointerEnd)
  host.addEventListener('keydown', onKeyDown)
  canvas.addEventListener('webglcontextlost', onContextLost)
  canvas.addEventListener('webglcontextrestored', onContextRestored)

  function destroy() {
    cancelAnimationFrame(frame)
    resize.disconnect()
    host.removeEventListener('pointerdown', onPointerDown)
    host.removeEventListener('pointermove', onPointerMove)
    host.removeEventListener('pointerup', onPointerEnd)
    host.removeEventListener('pointercancel', onPointerEnd)
    host.removeEventListener('keydown', onKeyDown)
    canvas.removeEventListener('webglcontextlost', onContextLost)
    canvas.removeEventListener('webglcontextrestored', onContextRestored)
    // 브라우저가 한 화면에 열어 두는 수에 한도가 있어 바로 돌려줌
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    canvas.remove()
  }

  try {
    setUp()
  } catch {
    // 셰이더를 못 만드는 기기. 그림만 빠짐
    destroy()
    return null
  }
  // 붙이는 순간 한 번 불려 첫 그림이 됨
  resize.observe(canvas)

  return {
    update(next) {
      look = next
      requestDraw()
    },
    destroy,
  }
}

function link(gl: WebGL2RenderingContext): WebGLProgram {
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX_SHADER],
    [gl.FRAGMENT_SHADER, FRAGMENT_SHADER],
  ] as const) {
    const shader = gl.createShader(type)
    if (shader === null) throw new Error('shader')
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  for (const [index, name] of ['aPosition', 'aNormal', 'aParam'].entries()) gl.bindAttribLocation(program, index, name)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'link')
  return program
}

function upload(gl: WebGL2RenderingContext, car: CarShape): Part[] {
  return [...buildCar(car)].map(([material, mesh]) => {
    const vertices = gl.createVertexArray()
    gl.bindVertexArray(vertices)
    for (const [index, data] of [mesh.positions, mesh.normals, mesh.params].entries()) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW)
      gl.enableVertexAttribArray(index)
      gl.vertexAttribPointer(index, 3, gl.FLOAT, false, 0, 0)
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mesh.indices), gl.STATIC_DRAW)
    gl.bindVertexArray(null)
    return { material, vertices, count: mesh.indices.length }
  })
}

/** 화면 색 → 빛의 양. 셰이더의 계산은 빛의 양으로 함 */
function linear(hex: string): number[] {
  const value = Number.parseInt(hex.slice(1), 16)
  return [value >> 16, (value >> 8) & 255, value & 255].map((channel) => (channel / 255) ** 2.2)
}

/** 차가 옆으로 서도 폭 안에, 키 큰 차도 높이 안에 들어오는 거리에서 봄 */
function cameraFor(car: CarShape, yaw: number, aspect: number) {
  const height = car.cabin.height
  const lookAt = height * 0.4
  const distance = Math.max((car.length + 0.5) / aspect, height + 0.95) / (2 * Math.tan(HALF_VIEW)) + 1.4
  const toEye = [Math.cos(yaw) * Math.cos(PITCH), Math.sin(PITCH), Math.sin(yaw) * Math.cos(PITCH)]
  const eye = [toEye[0] * distance, toEye[1] * distance + lookAt, toEye[2] * distance]
  const right = [Math.sin(yaw), 0, -Math.cos(yaw)]
  const up = [toEye[1] * right[2], toEye[2] * right[0] - toEye[0] * right[2], -toEye[1] * right[0]]
  const along = (axis: number[]) => -(axis[0] * eye[0] + axis[1] * eye[1] + axis[2] * eye[2])

  const near = 3
  const far = distance + 12
  const scaleY = 1 / Math.tan(HALF_VIEW)
  const scaleX = scaleY / aspect
  const depth = (far + near) / (near - far)
  const offset = (2 * far * near) / (near - far)
  const matrix = [0, 1, 2].flatMap((k) => [right[k] * scaleX, up[k] * scaleY, toEye[k] * depth, -toEye[k]])
  matrix.push(along(right) * scaleX, along(up) * scaleY, along(toEye) * depth + offset, -along(toEye))
  return { eye, matrix }
}
