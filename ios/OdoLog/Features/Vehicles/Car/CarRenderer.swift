import MetalKit

/// 셰이더와 모양을 한 번만 만들어 모든 차 그림이 나눠 씀. 못 만드는 기기면 nil
actor CarLibrary {
    static let shared = CarLibrary()

    struct Assets: Sendable {
        let device: any MTLDevice
        let queue: any MTLCommandQueue
        let car: any MTLRenderPipelineState
        let depth: any MTLDepthStencilState
        /// 그림자는 비쳐 보이는 것이라 깊이를 남기지 않음
        let shadowDepth: any MTLDepthStencilState
    }

    /// GPU 에 올린 차 한 종류
    struct Model: Sendable {
        // 한 번 채운 뒤 바꾸지 않는 버퍼라 스레드를 넘겨도 됨
        struct Part: @unchecked Sendable {
            let material: Int32
            let positions, normals, params, indices: any MTLBuffer
            let count: Int
        }

        let parts: [Part]
    }

    static let samples = 4
    static let colorFormat = MTLPixelFormat.bgra8Unorm
    static let depthFormat = MTLPixelFormat.depth32Float

    private var assets: Assets?
    private var failed = false
    private var models: [String: Model] = [:]

    /// 화면이 멈추지 않게 메인 밖에서. 셰이더는 글로 들어 있어 처음 한 번 기기에서 만듦
    func load(_ bodyType: String) async -> (Assets, Model)? {
        if assets == nil, !failed {
            assets = try? await Self.makeAssets()
            failed = assets == nil
        }
        guard let assets, let shape = CarData.shared.shapes[bodyType] else { return nil }
        if let known = models[bodyType] { return (assets, known) }
        guard let model = Self.upload(CarMesh(shape), assets.device) else { return nil }
        models[bodyType] = model
        return (assets, model)
    }

    private static func makeAssets() async throws -> Assets? {
        guard let device = MTLCreateSystemDefaultDevice(), let queue = device.makeCommandQueue() else { return nil }
        let library = try await device.makeLibrary(source: CarShader.source(CarData.shared.shader), options: nil)
        let descriptor = MTLRenderPipelineDescriptor()
        descriptor.vertexFunction = library.makeFunction(name: "carVertex")
        descriptor.fragmentFunction = library.makeFunction(name: "carFragment")
        descriptor.rasterSampleCount = samples
        descriptor.depthAttachmentPixelFormat = depthFormat
        let color = descriptor.colorAttachments[0]!
        color.pixelFormat = colorFormat
        // 차는 불투명(alpha 1)이라 섞어도 그대로, 그림자만 비침
        color.isBlendingEnabled = true
        color.sourceRGBBlendFactor = .one
        color.sourceAlphaBlendFactor = .one
        color.destinationRGBBlendFactor = .oneMinusSourceAlpha
        color.destinationAlphaBlendFactor = .oneMinusSourceAlpha
        let pipeline = try await device.makeRenderPipelineState(descriptor: descriptor)

        let depth = MTLDepthStencilDescriptor()
        depth.depthCompareFunction = .less
        depth.isDepthWriteEnabled = true
        let shadow = MTLDepthStencilDescriptor()
        shadow.depthCompareFunction = .less
        shadow.isDepthWriteEnabled = false
        guard let depthState = device.makeDepthStencilState(descriptor: depth),
              let shadowState = device.makeDepthStencilState(descriptor: shadow)
        else { return nil }
        return Assets(device: device, queue: queue, car: pipeline, depth: depthState, shadowDepth: shadowState)
    }

    private static func upload(_ mesh: CarMesh, _ device: any MTLDevice) -> Model? {
        func buffer<T>(_ values: [T]) -> (any MTLBuffer)? {
            values.withUnsafeBytes { device.makeBuffer(bytes: $0.baseAddress!, length: $0.count, options: .storageModeShared) }
        }
        var parts: [Model.Part] = []
        for (material, part) in mesh.parts {
            guard let positions = buffer(part.positions), let normals = buffer(part.normals),
                  let params = buffer(part.params), let indices = buffer(part.indices)
            else { return nil }
            parts.append(.init(material: material.rawValue, positions: positions, normals: normals, params: params, indices: indices, count: part.indices.count))
        }
        return Model(parts: parts)
    }
}

/// 셰이더의 겉. 빛 계산(함수들)은 웹 carShader.ts 에서 뽑은 것이라 이름을 GLSL 에 맞춤
nonisolated enum CarShader {
    /// 아래 Metal 의 Uniforms 와 칸 순서가 같아야 함. 뜻은 웹 carShader.ts 의 머리말
    struct Uniforms {
        var viewProjection = simd_float4x4()
        var eye = SIMD4<Float>()
        /// 차체 색(빛의 양)과 다크 화면 여부
        var paint = SIMD4<Float>()
        var wheel = SIMD4<Float>()
        var glass = SIMD4<Float>()
        var pillar = SIMD4<Float>()
        var door = SIMD4<Float>()
        var lamp = SIMD4<Float>()
        var body = SIMD4<Float>()
        var roof = SIMD4<Float>()
        var bed = SIMD4<Float>()
    }

    static func source(_ functions: String) -> String {
        """
        #include <metal_stdlib>
        using namespace metal;
        typedef float2 vec2;
        typedef float3 vec3;
        typedef float4 vec4;

        struct Uniforms {
          float4x4 viewProjection;
          float4 eye, paint, wheel, glass, pillar, door, lamp, body, roof, bed;
        };
        struct Varying { float4 position [[position]]; float3 P; float3 N; float3 Q; };

        vertex Varying carVertex(uint id [[vertex_id]],
                                 const device float3* positions [[buffer(0)]],
                                 const device float3* normals [[buffer(1)]],
                                 const device float3* params [[buffer(2)]],
                                 constant Uniforms& u [[buffer(3)]]) {
          Varying out;
          out.position = u.viewProjection * float4(positions[id], 1);
          out.P = positions[id];
          out.N = normals[id];
          out.Q = params[id];
          return out;
        }

        struct Car {
          vec3 P, N, Q;
          vec4 O;
          vec3 uEye, uPaint;
          int uMaterial;
          float uDark;
          vec4 uWheel, uGlass, uPillar, uDoor, uLamp, uBody;
          vec3 uRoof, uBed;
        \(functions)
        };

        fragment float4 carFragment(Varying in [[stage_in]],
                                    constant Uniforms& u [[buffer(3)]],
                                    constant int& material [[buffer(4)]]) {
          Car car;
          car.P = in.P; car.N = in.N; car.Q = in.Q; car.O = vec4(0);
          car.uEye = u.eye.xyz; car.uPaint = u.paint.xyz; car.uDark = u.paint.w;
          car.uMaterial = material;
          car.uWheel = u.wheel; car.uGlass = u.glass; car.uPillar = u.pillar; car.uDoor = u.door;
          car.uLamp = u.lamp; car.uBody = u.body; car.uRoof = u.roof.xyz; car.uBed = u.bed.xyz;
          car.shade();
          return car.O;
        }
        """
    }
}

extension CarShader.Uniforms {
    /// 카메라가 내려다보는 각, 화각의 반(라디안). 웹 carRenderer.ts 와 같은 값
    private nonisolated static let pitch: Float = 0.135
    private nonisolated static let halfView: Float = 0.17

    nonisolated init(car: CarShape, yaw: Float, aspect: Float, paint: SIMD3<Float>, dark: Bool) {
        self.init()
        func f(_ values: Double...) -> SIMD4<Float> {
            var out = SIMD4<Float>()
            for (i, value) in values.enumerated() { out[i] = Float(value) }
            return out
        }
        let (glass, doors) = (car.sideGlass, car.doors)
        self.paint = SIMD4(paint, dark ? 1 : 0)
        wheel = f(car.wheels[0], car.wheels[1], car.wheelRadius, car.archRadius)
        self.glass = f(glass.rear, glass.front, glass.bottom, glass.top)
        // 없는 기둥·지붕 유리·짐칸은 차 밖으로
        pillar = f(glass.pillars.first ?? 9, glass.pillars.dropFirst().first ?? 9, car.rearGlassBottom, doors.cut)
        door = f(doors.front, doors.middle, doors.rear ?? doors.middle, doors.handleY)
        lamp = f(car.frontLampY, car.rearLampY, car.bedWall == nil ? 0 : 1, car.bumperY)
        body = f(car.length, car.width, CarMesh.Profile(car.bottom)(0) + 0.067, doors.rear == nil ? 0 : 1)
        roof = car.glassRoof.map { f($0[0], $0[1], car.cabin.topHalfWidth - 0.105) } ?? f(9, 9, 0)
        bed = car.bed.map { f($0[0], $0[1], $0[2]) } ?? f(-90, -90, 0)
        setCamera(car, yaw: yaw, aspect: aspect)
    }

    /// 차가 옆으로 서도 폭 안에, 키 큰 차도 높이 안에 들어오는 거리에서 봄
    private nonisolated mutating func setCamera(_ car: CarShape, yaw: Float, aspect: Float) {
        let height = Float(car.cabin.height)
        let lookAt = height * 0.4
        let distance = max((Float(car.length) + 0.5) / aspect, height + 0.95) / (2 * tan(Self.halfView)) + 1.4
        let toEye = SIMD3<Float>(cos(yaw) * cos(Self.pitch), sin(Self.pitch), sin(yaw) * cos(Self.pitch))
        let position = toEye * distance + [0, lookAt, 0]
        let right = SIMD3<Float>(sin(yaw), 0, -cos(yaw))
        let up = simd_cross(toEye, right)

        let near: Float = 3
        let far = distance + 12
        let scaleY = 1 / tan(Self.halfView)
        let scaleX = scaleY / aspect
        // Metal 의 깊이는 0~1(WebGL 은 -1~1)
        let depth = far / (near - far)
        let offset = far * near / (near - far)
        func column(_ k: Int) -> SIMD4<Float> { [right[k] * scaleX, up[k] * scaleY, toEye[k] * depth, -toEye[k]] }
        viewProjection = simd_float4x4(columns: (
            column(0), column(1), column(2),
            [-simd_dot(right, position) * scaleX, -simd_dot(up, position) * scaleY, -simd_dot(toEye, position) * depth + offset, simd_dot(toEye, position)]
        ))
        eye = SIMD4(position, 1)
    }
}
