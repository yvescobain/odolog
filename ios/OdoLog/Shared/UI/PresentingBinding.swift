import SwiftUI

extension Binding where Value == Bool {
    /// 값이 있으면 열림. 창 밖을 눌러 닫혀도 값을 비워 다음 창이 다시 뜨게
    init<Item>(presenting item: Binding<Item?>) {
        self.init(
            get: { item.wrappedValue != nil },
            set: { if !$0 { item.wrappedValue = nil } }
        )
    }
}
