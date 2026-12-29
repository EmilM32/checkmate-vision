import { CopyGame } from "@/components/analysis/copy-game"
import { MoveList } from "@/components/analysis/move-list"
import { OpeningName } from "@/components/analysis/opening-name"

/**
 * The move list between the opening name and the copy buttons; only the list
 * scrolls.
 */
export function MovesSection() {
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <OpeningName />
      <div className="min-h-0 flex-1">
        <MoveList />
      </div>
      <CopyGame />
    </div>
  )
}
