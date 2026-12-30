# CheckMate Vision v1.1.0

Release date: 2026-12-30

Chess game analysis in the browser, free and without an account:
https://checkmate-vision.vercel.app

This version adds openings.

## New

- The name of the opening above the move list, and the place where a game leaves the known
  lines.
- "Openings" shows the known moves on a thin frame around the board, and in a tab on a phone.
  Each move has its part of a million Lichess games and how those games ended.
- "Find an opening" searches by name or ECO code and puts the moves on the board.
- Opening training in Practice mode: play a line from memory with White or Black. The app plays
  the other side and shows the known move after a mistake. Your own game comes back at the end.
- Moves on the board with the keyboard: Tab to the board, arrows, Enter. The squares and the
  moves have names for a screen reader.
- "Copy FEN" and "Copy PGN" under the move list.
- A link to the sample game: https://checkmate-vision.vercel.app/?sample=1

## Better

- Captured pieces are counted by kind, in the color of the side that lost them.
- A phone has more room for the board. The rarer tools are in the "more options" menu, on a
  computer too.
- The page scrolls again on phones. The panel under the board could not be reached.

## Privacy

The analysis runs on your device, and the openings are built into the app. Games and settings
are saved only in your browser.

## Limits

- One variation is kept at a time.
- Results of a training are not saved, and a refresh ends it.
- There is no multiplayer, no account and no cloud storage.
- The board has not been tried with a real screen reader yet.
- With a very large system font on a phone, some labels are cut off.

## License

GNU GPL 3.0. The Stockfish engine has its own license, shown in "Help". The names of the
openings and the numbers come from the Lichess data, which is in the public domain (CC0).

The full list of changes is in `CHANGELOG.md` in the repository.
