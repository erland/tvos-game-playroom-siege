import GameController
import SpriteKit
import SwiftUI

@main
struct PlayroomSiegeApp: App {
    var body: some SwiftUI.Scene {
        WindowGroup {
            Root().ignoresSafeArea()
        }
    }
}

private struct Root: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> RootController { RootController() }
    func updateUIViewController(_ controller: RootController, context: Context) {}
}

/// Under en match går handkontrollerna bara till spelet, så att B (bygg) inte
/// samtidigt backar ur appen. I menyerna styr de fokus som vanligt.
final class RootController: GCEventViewController {
    private let model = GameModel()

    override func viewDidLoad() {
        super.viewDidLoad()
        model.onScreenChange = { [weak self] screen in
            self?.controllerUserInteractionEnabled = screen != .playing
        }
        controllerUserInteractionEnabled = true

        let host = UIHostingController(rootView: ContentView(model: model))
        addChild(host)
        host.view.frame = view.bounds
        host.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(host.view)
        host.didMove(toParent: self)
    }
}
