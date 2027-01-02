import SpriteKit

extension SKColor {
    convenience init(hex: UInt32, alpha: CGFloat = 1) {
        self.init(red: CGFloat((hex >> 16) & 0xff) / 255, green: CGFloat((hex >> 8) & 0xff) / 255,
                  blue: CGFloat(hex & 0xff) / 255, alpha: alpha)
    }
}

enum Palette {
    static let players = [SKColor(hex: 0xff6a52), SKColor(hex: 0x4da3ff)]
    static let confetti = [0xffd166, 0x06d6a0, 0xef476f, 0x4cc9f0, 0xffffff].map { SKColor(hex: UInt32($0)) }
    static let yellow = SKColor(hex: 0xffd166)
    static let panel = SKColor(hex: 0x2e2562, alpha: 0.92)
}

/// Spelets koordinater har origo uppe till vänster, SpriteKits nere till vänster.
func point(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: x, y: 1080 - y) }

/// En cirkelbåge som börjar längst upp och går medurs.
func arcPath(radius: Double, part: Double = 1) -> CGPath {
    let path = CGMutablePath()
    path.addArc(center: .zero, radius: radius, startAngle: .pi / 2,
                endAngle: .pi / 2 - .pi * 2 * part, clockwise: true)
    return path
}

/// Återanvänder noder från bildruta till bildruta.
@MainActor
final class SpritePool {
    private let parent: SKNode
    private var nodes: [SKSpriteNode] = []
    private var used = 0

    init(parent: SKNode) { self.parent = parent }

    func begin() { used = 0 }

    func end() {
        for i in used..<nodes.count { nodes[i].isHidden = true }
    }

    private func next(z: Double) -> SKSpriteNode {
        if used == nodes.count {
            let node = SKSpriteNode()
            nodes.append(node)
            parent.addChild(node)
        }
        let node = nodes[used]
        used += 1
        node.isHidden = false
        node.alpha = 1
        node.zRotation = 0
        node.blendMode = .alpha
        node.anchorPoint = CGPoint(x: 0.5, y: 0.5)
        node.zPosition = z
        return node
    }

    /// Bilderna är sparade i dubbel upplösning.
    @discardableResult
    func sprite(_ texture: SKTexture, _ x: Double, _ y: Double, z: Double,
                scale: Double = 0.5, angle: Double = 0, alpha: Double = 1) -> SKSpriteNode {
        let node = next(z: z)
        node.texture = texture
        node.size = CGSize(width: texture.size().width * scale, height: texture.size().height * scale)
        node.position = point(x, y)
        node.zRotation = -angle
        node.alpha = alpha
        return node
    }

    /// Ljus som läggs till det som redan ritats.
    @discardableResult
    func light(_ texture: SKTexture, _ x: Double, _ y: Double, z: Double,
               width: Double, height: Double, alpha: Double) -> SKSpriteNode {
        let node = next(z: z)
        node.texture = texture
        node.size = CGSize(width: width, height: height)
        node.position = point(x, y)
        node.blendMode = .add
        node.alpha = min(1, alpha)
        return node
    }

    func rect(_ x: Double, _ y: Double, _ w: Double, _ h: Double, _ color: SKColor, z: Double) {
        let node = next(z: z)
        node.texture = nil
        node.color = color
        node.size = CGSize(width: w, height: h)
        node.position = point(x, y)
    }
}
