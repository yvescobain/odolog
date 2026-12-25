import MetalKit
import SwiftUI

/// 차 종류의 3D 그림에 차 색을 입힌 것. 좌우로 끌면 돌아감(DESIGN 8-3)
/// 바뀔 때만 한 번 그림. 못 그리는 기기면 자리째 사라지고 화면은 그대로
struct CarStage: View {
    let bodyType: String
    /// 차체 색 이름. 안 골랐거나 모르는 색이면 은색
    let color: String?
    var height: CGFloat = 220

    @Environment(\.colorScheme) private var scheme
    @State private var unavailable = false

    var body: some View {
        if !unavailable {
            CarCanvas(
                bodyType: bodyType,
                paint: CarPaint.swatch(CarPaint.known(color) ?? "SILVER"),
                dark: scheme == .dark,
                unavailable: $unavailable
            )
            .frame(maxWidth: .infinity)
            .frame(height: height)
            .accessibilityElement()
            .accessibilityAddTraits(.isImage)
            .accessibilityLabel(Text(verbatim: [BodyType.label(bodyType), CarPaint.known(color).map(CarPaint.label)].compactMap { $0 }.joined(separator: ", ")))
            .accessibilityIdentifier("car-stage")
        }
    }
}

private struct CarCanvas: UIViewRepresentable {
    let bodyType: String
    let paint: Color
    let dark: Bool
    @Binding var unavailable: Bool

    func makeUIView(context: Context) -> CarView {
        CarView()
    }

    func updateUIView(_ view: CarView, context: Context) {
        view.show(bodyType: bodyType, paint: UIColor(paint), dark: dark) { unavailable = true }
    }

    static func dismantleUIView(_ view: CarView, coordinator: ()) {
        view.stop()
    }
}

/// 그림이 바뀌거나 도는 동안만 그리는 화면
final class CarView: MTKView, MTKViewDelegate {
    private var bodyType = ""
    private var paint = SIMD3<Float>()
    private var dark = false
    private var assets: CarLibrary.Assets?
    private var model: CarLibrary.Model?
    private var shape: CarShape?
    private var loading: Task<Void, Never>?

    private var yaw: Float = 0.7
    /// 한 프레임(1/60초)에 도는 각
    private var speed: Float = 0
    private var link: CADisplayLink?
    private let pan = UIPanGestureRecognizer()

    init() {
        super.init(frame: .zero, device: nil)
        delegate = self
        // 스스로 돌지 않음. setNeedsDisplay 때만 한 번
        isPaused = true
        enableSetNeedsDisplay = true
        isOpaque = false
        backgroundColor = .clear
        clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0)
        colorPixelFormat = CarLibrary.colorFormat
        depthStencilPixelFormat = CarLibrary.depthFormat
        sampleCount = CarLibrary.samples
        // 색 값이 sRGB 라고 알림. 없으면 넓은 색 화면에서 진하게 나옴
        (layer as? CAMetalLayer)?.colorspace = CGColorSpace(name: CGColorSpace.sRGB)

        pan.addTarget(self, action: #selector(turn))
        addGestureRecognizer(pan)
    }

    @available(*, unavailable)
    required init(coder: NSCoder) { fatalError("init(coder:)") }

    func show(bodyType: String, paint: UIColor, dark: Bool, failed: @escaping @MainActor () -> Void) {
        var (r, g, b, a): (CGFloat, CGFloat, CGFloat, CGFloat) = (0, 0, 0, 0)
        paint.getRed(&r, green: &g, blue: &b, alpha: &a)
        // 화면 색 → 빛의 양
        self.paint = SIMD3(Float(pow(r, 2.2)), Float(pow(g, 2.2)), Float(pow(b, 2.2)))
        self.dark = dark
        guard bodyType != self.bodyType else {
            setNeedsDisplay()
            return
        }
        self.bodyType = bodyType
        loading?.cancel()
        // 만드는 동안은 앞의 차를 그대로 보여 줌
        loading = Task { [weak self] in
            let loaded = await CarLibrary.shared.load(bodyType)
            guard let self, !Task.isCancelled else { return }
            guard let (assets, model) = loaded else {
                failed()
                return
            }
            self.assets = assets
            self.model = model
            self.shape = CarData.shared.shapes[bodyType]
            self.device = assets.device
            self.setNeedsDisplay()
        }
    }

    func stop() {
        loading?.cancel()
        link?.invalidate()
        link = nil
    }

    // MARK: 돌리기

    /// 옆으로 끌 때만. 위아래로 밀면 화면이 스크롤됨
    /// 바깥 스크롤의 손짓도 여기에 물어 오므로 우리 것만 막음. 다 막으면 차 위에서 스크롤이 안 됨
    override func gestureRecognizerShouldBegin(_ recognizer: UIGestureRecognizer) -> Bool {
        guard recognizer === pan else { return super.gestureRecognizerShouldBegin(recognizer) }
        let velocity = pan.velocity(in: self)
        return abs(velocity.x) > abs(velocity.y)
    }

    @objc private func turn(_ pan: UIPanGestureRecognizer) {
        let step: Float = 0.0095
        switch pan.state {
        case .began:
            stopSpinning()
        case .changed:
            yaw += Float(pan.translation(in: self).x) * step
            pan.setTranslation(.zero, in: self)
            setNeedsDisplay()
        case .ended:
            guard !UIAccessibility.isReduceMotionEnabled else { return }
            speed = max(-0.06, min(0.06, Float(pan.velocity(in: self).x) / 60 * step))
            let link = CADisplayLink(target: self, selector: #selector(spin))
            link.add(to: .main, forMode: .common)
            self.link = link
        default:
            break
        }
    }

    /// 손을 뗀 뒤 조금 더 돌다 멈춤. 화면 주사율과 무관하게 같은 시간
    @objc private func spin(_ link: CADisplayLink) {
        let frames = Float((link.targetTimestamp - link.timestamp) * 60)
        yaw += speed * frames
        speed *= pow(0.86, frames)
        setNeedsDisplay()
        if abs(speed) < 0.0008 { stopSpinning() }
    }

    private func stopSpinning() {
        speed = 0
        link?.invalidate()
        link = nil
    }

    // MARK: 그리기

    func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {
        setNeedsDisplay()
    }

    func draw(in view: MTKView) {
        guard let assets, let model, let shape, drawableSize.width > 0, drawableSize.height > 0,
              let pass = currentRenderPassDescriptor, let drawable = currentDrawable,
              let commands = assets.queue.makeCommandBuffer(),
              let encoder = commands.makeRenderCommandEncoder(descriptor: pass)
        else { return }
        var uniforms = CarShader.Uniforms(
            car: shape, yaw: yaw, aspect: Float(drawableSize.width / drawableSize.height), paint: paint, dark: dark
        )
        encoder.setRenderPipelineState(assets.car)
        encoder.setVertexBytes(&uniforms, length: MemoryLayout<CarShader.Uniforms>.stride, index: 3)
        encoder.setFragmentBytes(&uniforms, length: MemoryLayout<CarShader.Uniforms>.stride, index: 3)
        for part in model.parts {
            var material = part.material
            encoder.setDepthStencilState(material == CarMesh.Material.shadow.rawValue ? assets.shadowDepth : assets.depth)
            encoder.setVertexBuffer(part.positions, offset: 0, index: 0)
            encoder.setVertexBuffer(part.normals, offset: 0, index: 1)
            encoder.setVertexBuffer(part.params, offset: 0, index: 2)
            encoder.setFragmentBytes(&material, length: MemoryLayout<Int32>.stride, index: 4)
            encoder.drawIndexedPrimitives(type: .triangle, indexCount: part.count, indexType: .uint32, indexBuffer: part.indices, indexBufferOffset: 0)
        }
        encoder.endEncoding()
        commands.present(drawable)
        commands.commit()
    }
}
