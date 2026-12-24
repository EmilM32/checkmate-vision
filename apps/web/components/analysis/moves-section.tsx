import { CopyGame } from "@/components/analysis/copy-game"
import { MoveList } from "@/components/analysis/move-list"

/** The move list with the copy buttons under it; only the list scrolls. */
export function MovesSection() {
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div className="min-h-0 flex-1">
        <MoveList />
      </div>
      <CopyGame />
    </div>
  )
}
