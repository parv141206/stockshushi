/** Friendly names for Lichess puzzle themes. `opening:<Family>` keys come from the puzzle's opening tag. */
export const THEME_GROUPS: { title: string; themes: [key: string, name: string][] }[] = [
  { title: "Tactics", themes: [
    ["fork", "Forks"], ["pin", "Pins"], ["skewer", "Skewers"], ["discoveredAttack", "Discovered attacks"], ["discoveredCheck", "Discovered checks"], ["doubleCheck", "Double checks"],
    ["hangingPiece", "Hanging pieces"], ["trappedPiece", "Trapped pieces"], ["capturingDefender", "Remove the defender"], ["deflection", "Deflection"], ["attraction", "Attraction"],
    ["sacrifice", "Sacrifices"], ["intermezzo", "In-between moves"], ["clearance", "Clearance"], ["interference", "Interference"], ["xRayAttack", "X-ray attacks"],
  ] },
  { title: "Checkmates", themes: [
    ["mateIn1", "Mate in 1"], ["mateIn2", "Mate in 2"], ["mateIn3", "Mate in 3"], ["mateIn4", "Mate in 4"], ["mateIn5", "Mate in 5 or more"],
    ["backRankMate", "Back rank mate"], ["smotheredMate", "Smothered mate"], ["pillsburysMate", "Pillsbury's mate"], ["operaMate", "Opera mate"], ["epauletteMate", "Epaulette mate"],
    ["hookMate", "Hook mate"], ["cornerMate", "Corner mate"], ["arabianMate", "Arabian mate"], ["anastasiaMate", "Anastasia's mate"], ["swallowstailMate", "Swallow's tail mate"],
    ["morphysMate", "Morphy's mate"], ["triangleMate", "Triangle mate"], ["blindSwineMate", "Blind swine mate"], ["killBoxMate", "Kill box mate"], ["dovetailMate", "Dovetail mate"],
    ["bodenMate", "Boden's mate"], ["doubleBishopMate", "Two bishops mate"], ["vukovicMate", "Vukovic mate"], ["balestraMate", "Balestra mate"],
  ] },
  { title: "Middlegame", themes: [
    ["middlegame", "All middlegames"], ["kingsideAttack", "Kingside attack"], ["queensideAttack", "Queenside attack"], ["attackingF2F7", "Attacking f2 and f7"], ["exposedKing", "Exposed king"],
    ["quietMove", "Quiet moves"], ["defensiveMove", "Defending"], ["collinearMove", "Moves along the line"],
  ] },
  { title: "Endgames", themes: [
    ["endgame", "All endgames"], ["pawnEndgame", "Pawn endgames"], ["rookEndgame", "Rook endgames"], ["bishopEndgame", "Bishop endgames"], ["knightEndgame", "Knight endgames"],
    ["queenEndgame", "Queen endgames"], ["queenRookEndgame", "Queen and rook"], ["advancedPawn", "Advanced pawns"], ["promotion", "Promotion"], ["underPromotion", "Underpromotion"], ["zugzwang", "Zugzwang"],
  ] },
  { title: "Openings", themes: [
    ["opening", "All openings"], ["opening:Sicilian_Defense", "Sicilian"], ["opening:French_Defense", "French"], ["opening:Caro-Kann_Defense", "Caro-Kann"], ["opening:Italian_Game", "Italian Game"],
    ["opening:Ruy_Lopez", "Ruy Lopez"], ["opening:Scotch_Game", "Scotch Game"], ["opening:London_System", "London System"], ["opening:Queens_Pawn_Game", "Queen's Pawn"], ["opening:Queens_Gambit_Declined", "Queen's Gambit Declined"],
    ["opening:Queens_Gambit_Accepted", "Queen's Gambit Accepted"], ["opening:Slav_Defense", "Slav"], ["opening:Kings_Indian_Defense", "King's Indian"], ["opening:English_Opening", "English"],
    ["opening:Scandinavian_Defense", "Scandinavian"], ["opening:Vienna_Game", "Vienna Game"], ["opening:Pirc_Defense", "Pirc"],
  ] },
];
const NAMES = new Map<string, string>([...THEME_GROUPS.flatMap((g) => g.themes), ["castling", "Castling"], ["enPassant", "En passant"], ["missed", "Missed puzzles"]]);

/** Friendly name, or null for labels nobody trains on ("short", "crushing"). */
export function themeName(key: string): string | null {
  if (key === "middlegame") return "Middlegame";
  if (key === "endgame") return "Endgame";
  if (key === "opening") return "Opening";
  return NAMES.get(key) ?? (key.startsWith("opening:") ? key.slice(8).replaceAll("_", " ") : null);
}
