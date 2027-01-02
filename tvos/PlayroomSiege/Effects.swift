import SpriteKit

/// Bitar, konfetti, fjädrar, damm och blixtar.
@MainActor
final class Effects {
    private struct Falling {
        let node: SKSpriteNode
        var vx, vy, age: Double
        let life, spin, gravity, drag: Double
        let flips: Bool
    }

    private let parent: SKNode
    private let textures: Textures
    private var falling: [Falling] = []
    private var fading: [SKNode] = []
    private lazy var dot: SKTexture = Self.circleTexture()

    init(parent: SKNode, textures: Textures) {
        self.parent = parent
        self.textures = textures
    }

    private static func circleTexture() -> SKTexture {
        let image = UIGraphicsImageRenderer(size: CGSize(width: 64, height: 64)).image { context in
            UIColor(hex: 0xf3e2c8).setFill()
            context.cgContext.fillEllipse(in: CGRect(x: 0, y: 0, width: 64, height: 64))
        }
        return SKTexture(image: image)
    }

    func clear() {
        falling.forEach { $0.node.removeFromParent() }
        fading.forEach { $0.removeFromParent() }
        falling = []
        fading = []
    }

    private func fall(_ node: SKSpriteNode, _ x: Double, _ y: Double, speed: Double,
                      gravity: Double, drag: Double, flips: Bool = false, spin: Double = 8) {
        let angle = Double.random(in: 0..<(.pi * 2))
        let velocity = Double.random(in: 60...(60 + speed))
        node.position = point(x, y)
        node.zPosition = 1500
        parent.addChild(node)
        falling.append(Falling(node: node, vx: cos(angle) * velocity, vy: sin(angle) * velocity * 0.7 - 130, age: 0,
                               life: Double.random(in: 0.6...1.3), spin: Double.random(in: -spin...spin),
                               gravity: gravity, drag: drag, flips: flips))
    }

    func chips(_ x: Double, _ y: Double, count: Int, player: Int) {
        let texture = textures["chip_\(player)"]
        for _ in 0..<count {
            let scale = 0.5 * (0.5 + Double.random(in: 7...15) / 16)
            let size = CGSize(width: texture.size().width * scale, height: texture.size().height * scale)
            fall(SKSpriteNode(texture: texture, size: size), x, y, speed: 230, gravity: 520, drag: 1)
        }
    }

    func confetti(_ x: Double, _ y: Double, count: Int) {
        for i in 0..<count {
            let side = Double.random(in: 7...15)
            let node = SKSpriteNode(color: Palette.confetti[i % Palette.confetti.count],
                                    size: CGSize(width: side, height: side))
            fall(node, x, y, speed: 340, gravity: 520, drag: 1, flips: true)
        }
    }

    func feathers(_ x: Double, _ y: Double, count: Int) {
        for i in 0..<count {
            let side = Double.random(in: 7...15)
            let node = SKSpriteNode(color: i % 2 == 0 ? .white : SKColor(hex: 0xeee3ff),
                                    size: CGSize(width: side * 2.2, height: side * 0.35))
            fall(node, x, y, speed: 230, gravity: 90, drag: 2.5, spin: 2)
        }
    }

    private func fade(_ node: SKNode, _ x: Double, _ y: Double, life: Double, _ actions: [SKAction]) {
        node.position = point(x, y)
        node.zPosition = 1500
        parent.addChild(node)
        fading.append(node)
        actions.forEach { $0.duration = life }
        node.run(.sequence([.group(actions), .removeFromParent()]))
    }

    func flash(_ x: Double, _ y: Double, size: Double, life: Double) {
        let node = SKSpriteNode(texture: textures["glow_warm"], size: CGSize(width: size, height: size))
        node.blendMode = .add
        fade(node, x, y, life: life, [.fadeOut(withDuration: life), .scale(to: 1.3, duration: life)])
    }

    func dust(_ x: Double, _ y: Double, size: Double, life: Double) {
        let node = SKSpriteNode(texture: dot, size: CGSize(width: size * 1.6, height: size * 1.6))
        node.setScale(0.4)
        node.alpha = 0.35
        fade(node, x, y, life: life,
             [.fadeOut(withDuration: life), .scale(to: 1, duration: life), .moveBy(x: 0, y: life * 14, duration: life)])
    }

    func wave(_ x: Double, _ y: Double, size: Double, life: Double, color: SKColor) {
        let node = SKShapeNode(circleOfRadius: size)
        node.strokeColor = color
        node.fillColor = .clear
        node.lineWidth = 9
        node.setScale(0.25)
        fade(node, x, y, life: life, [.fadeOut(withDuration: life), .scale(to: 1.25, duration: life)])
    }

    func update(_ dt: Double) {
        for i in falling.indices {
            falling[i].age += dt
            falling[i].vy += falling[i].gravity * dt
            falling[i].vx *= 1 - dt * falling[i].drag
            let f = falling[i]
            f.node.position.x += f.vx * dt
            f.node.position.y -= f.vy * dt
            f.node.zRotation += f.spin * dt
            if f.flips { f.node.yScale = max(0.1, abs(cos(f.age * 12 + f.spin))) }
            f.node.alpha = max(0, min(1, (1 - f.age / f.life) * 2.5))
            if f.age >= f.life { f.node.removeFromParent() }
        }
        falling.removeAll { $0.age >= $0.life }
        fading.removeAll { $0.parent == nil }
    }
}
