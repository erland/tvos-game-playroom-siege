import SpriteKit

/// Läser bilderna i art3d/, renderade av `npm run build:art`.
@MainActor
final class Textures {
    static let directions = 32
    static let phases = 4

    private var textures: [String: SKTexture] = [:]
    private var carts: [[SKTexture]] = []

    init() {
        for url in Bundle.main.urls(forResourcesWithExtension: "webp", subdirectory: "art3d") ?? [] {
            guard let image = UIImage(contentsOfFile: url.path) else { fatalError("Kan inte läsa \(url.lastPathComponent)") }
            textures[url.deletingPathExtension().lastPathComponent] = SKTexture(image: image)
        }
        // Vagnarnas bildark: 16 kolumner och 8 rader, med början uppe till vänster.
        carts = (0..<2).map { player in
            let sheet = self["carts_\(player)"]
            return (0..<Self.directions * Self.phases).map { i in
                SKTexture(rect: CGRect(x: CGFloat(i % 16) / 16, y: 1 - CGFloat(i / 16 + 1) / 8,
                                       width: 1 / 16, height: 1 / 8), in: sheet)
            }
        }
        SKTexture.preload(Array(textures.values)) {}
    }

    subscript(name: String) -> SKTexture {
        guard let texture = textures[name] else { fatalError("Bilden \(name) saknas") }
        return texture
    }

    func cart(player: Int, frame: Int) -> SKTexture { carts[player][frame] }
}
