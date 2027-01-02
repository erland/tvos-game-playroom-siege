import GameController

/// Styrning per bildruta i samma form som spellogiken vill ha den.
enum Pads {
    static func extended() -> [GCController] {
        GCController.controllers().filter { $0.extendedGamepad != nil }
    }

    /// Siri Remote och andra enkla kontroller.
    private static func remotes() -> [GCController] {
        GCController.controllers().filter { $0.extendedGamepad == nil && $0.microGamepad != nil }
    }

    /// [x, y, skjut, bygg] för en handkontroll. Spelets y-axel pekar nedåt.
    private static func read(_ pad: GCExtendedGamepad) -> [Double] {
        var x = Double(pad.leftThumbstick.xAxis.value)
        var y = -Double(pad.leftThumbstick.yAxis.value)
        if hypot(x, y) < 0.22 { x = 0; y = 0 }
        if pad.dpad.left.isPressed { x = -1 }
        if pad.dpad.right.isPressed { x = 1 }
        if pad.dpad.up.isPressed { y = -1 }
        if pad.dpad.down.isPressed { y = 1 }
        let fire = pad.buttonA.isPressed || pad.rightTrigger.isPressed
        let build = pad.buttonB.isPressed || pad.buttonX.isPressed
        return [x, y, fire ? 1 : 0, build ? 1 : 0]
    }

    private static func read(remote pad: GCMicroGamepad) -> [Double] {
        pad.reportsAbsoluteDpadValues = false
        var x = Double(pad.dpad.xAxis.value)
        var y = -Double(pad.dpad.yAxis.value)
        if hypot(x, y) < 0.2 { x = 0; y = 0 }
        return [x * 1.5, y * 1.5, pad.buttonA.isPressed ? 1 : 0, pad.buttonX.isPressed ? 1 : 0]
    }

    /// Ensam spelare får använda vad som helst. Två spelare har var sin handkontroll.
    static func controls(players: Int) -> [Double] {
        if players == 2 {
            let pads = extended()
            return (0..<2).flatMap { i in
                i < pads.count ? read(pads[i].extendedGamepad!) : [0, 0, 0, 0]
            }
        }
        var result: [Double] = [0, 0, 0, 0]
        let all = extended().map { read($0.extendedGamepad!) } + remotes().map { read(remote: $0.microGamepad!) }
        for input in all {
            for i in 0..<4 where abs(input[i]) > abs(result[i]) { result[i] = input[i] }
        }
        return result
    }

    static func menuPressed() -> Bool {
        GCController.controllers().contains {
            $0.extendedGamepad?.buttonMenu.isPressed ?? $0.microGamepad?.buttonMenu.isPressed ?? false
        }
    }
}
