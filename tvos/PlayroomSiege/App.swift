import SpriteKit
import SwiftUI

@main
struct PlayroomSiegeApp: App {
    @State private var scene = GameScene()

    var body: some Scene {
        WindowGroup {
            SpriteView(scene: scene, debugOptions: [.showsFPS])
                .ignoresSafeArea()
        }
    }
}
