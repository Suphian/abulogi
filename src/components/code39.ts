// Code 39 subset for parcel IDs. Each character has nine alternating bars
// and spaces (narrow or wide), starting and ending with a bar.
export const code39: Readonly<Record<string, string>> = {
  "*": "nwnnwnwnn",
  A: "wnnnnwnnw",
  B: "nnwnnwnnw",
  U: "wwnnnnnnw",
  "-": "nwnnnnwnw",
  0: "nnnwwnwnn",
  1: "wnnwnnnnw",
  2: "nnwwnnnnw",
  3: "wnwwnnnnn",
  4: "nnnnwwnnw",
  5: "wnnnwwnnn",
  6: "nnwnwwnnn",
  7: "nnnnnwwnw",
  8: "wnnnnwwnn",
  9: "nnwnnwwnn",
};
