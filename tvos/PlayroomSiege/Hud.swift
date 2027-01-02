import SpriteKit

/// Ställningen överst: tid, poäng, last och batteri.
@MainActor
final class Hud {
    @MainActor
    private struct Side {
        let name = Hud.label(size: 32)
        let score = Hud.label(size: 32)
        var blocks: [SKSpriteNode] = []
        let battery = SKSpriteNode(color: .green, size: CGSize(width: 140, height: 22))
    }

    let node = SKNode()
    private let clock = Hud.label(size: 40)
    private var sides = [Side(), Side()]

    init(textures: Textures) {
        node.zPosition = 3000
        panel(874, 10, 172, 60)
        add(clock, 960, 42)
        for i in 0..<2 {
            let x = i == 0 ? 16.0 : 1504.0
            panel(x, 10, 400, 106)
            sides[i].name.horizontalAlignmentMode = .left
            sides[i].name.fontColor = Palette.players[i]
            add(sides[i].name, x + 22, 42)
            sides[i].score.horizontalAlignmentMode = .right
            sides[i].score.fontColor = Palette.yellow
            add(sides[i].score, x + 378, 42)
            for b in 0..<8 {
                let texture = textures["block_\(b % 4)"]
                let block = SKSpriteNode(texture: texture, size: CGSize(width: texture.size().width * 0.4,
                                                                       height: texture.size().height * 0.4))
                add(block, x + 32 + Double(b) * 24, 86)
                sides[i].blocks.append(block)
            }
            let track = SKSpriteNode(color: SKColor(white: 0, alpha: 0.45), size: CGSize(width: 140, height: 22))
            track.anchorPoint = CGPoint(x: 0, y: 0.5)
            add(track, x + 238, 85)
            sides[i].battery.anchorPoint = CGPoint(x: 0, y: 0.5)
            sides[i].battery.zPosition = 2
            add(sides[i].battery, x + 238, 85)
        }
    }

    private static func label(size: CGFloat) -> SKLabelNode {
        let label = SKLabelNode(fontNamed: "AvenirNext-Heavy")
        label.fontSize = size
        label.verticalAlignmentMode = .center
        label.zPosition = 2
        return label
    }

    private func add(_ child: SKNode, _ x: Double, _ y: Double) {
        child.position = point(x, y)
        if child.zPosition == 0 { child.zPosition = 1 }
        node.addChild(child)
    }

    private func panel(_ x: Double, _ y: Double, _ w: Double, _ h: Double) {
        let shape = SKShapeNode(rect: CGRect(x: x, y: 1080 - y - h, width: w, height: h), cornerRadius: 22)
        shape.fillColor = Palette.panel
        shape.strokeColor = SKColor(white: 1, alpha: 0.22)
        shape.lineWidth = 3
        node.addChild(shape)
    }

    func update(_ state: Snapshot, labels: [String]) {
        let seconds = Int(state.timeLeft.rounded(.up))
        clock.text = String(format: "%d:%02d", seconds / 60, seconds % 60)
        clock.fontColor = seconds <= 30 ? Palette.yellow : .white
        for (i, v) in state.vehicles.enumerated() {
            sides[i].name.text = labels[i]
            sides[i].score.text = "★ \(state.score[i])"
            for (b, block) in sides[i].blocks.enumerated() { block.alpha = b < v.blocks ? 1 : 0.18 }
            sides[i].battery.color = SKColor(hex: v.battery < 20 ? 0xef476f : 0x43d488)
            sides[i].battery.size.width = 140 * v.battery / 100
        }
    }
}
