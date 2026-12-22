import type { MoveReview } from "@/lib/chess/move-review"

type Translate = (
  key: string,
  values?: Record<string, string | number>
) => string

/** The review of a move as one readable sentence, without evaluations. */
export function getMoveSentence(
  { classification, winChanceLoss, best }: MoveReview,
  t: Translate
): string {
  switch (classification) {
    case "brilliant":
    case "great":
      return t(`moveCard.sentence.${classification}`)
    case "best":
      // The class allows a small loss, so the engine may have picked another
      // move; calling the played one its best would be false.
      return best
        ? t("moveCard.sentence.asGoodAs", { move: best.san })
        : t("moveCard.sentence.best")
    case "good":
      return [
        t("moveCard.sentence.good"),
        best && t("moveCard.sentence.preferred", { move: best.san }),
      ]
        .filter(Boolean)
        .join(" ")
    default: {
      const points = Math.round(winChanceLoss)
      return [
        points >= 1
          ? t(`moveCard.sentence.${classification}Loss`, { points })
          : t(`moveCard.sentence.${classification}`),
        best && t("moveCard.sentence.better", { move: best.san }),
      ]
        .filter(Boolean)
        .join(" ")
    }
  }
}
