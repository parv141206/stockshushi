import type { Arrow } from "@/components/board/board";

export interface Example {
  /** Shown above the board: what to look for, without giving the move away. */
  ask: string;
  fen: string;
  /** SAN moves that count as the featured idea, best first. Checked with Stockfish 19 at depth 18: within 0.4 pawns of its top move. */
  best: string[];
  /** Why it works. Drawn with `arrows` once the user has found it. */
  why: string;
  arrows: Arrow[];
}
export interface Lesson {
  slug: string;
  title: string;
  goal: string;
  idea: string[];
  /** Questions to ask during a real game. */
  checklist: string[];
  examples: Example[];
  /** Lichess puzzle themes for practice. */
  practice: { theme: string; label: string }[];
}

export const LESSONS: Lesson[] = [
  {
    slug: "loose-pieces", title: "Loose pieces", goal: "Spot what is undefended before every move.",
    idea: [
      "Most games around 1300 are not lost to deep plans. They are lost because one piece had no defender and somebody noticed.",
      "A piece without a defender is loose. One loose piece is a target for a queen check, a fork or a discovered attack. Two loose pieces are an invitation.",
    ],
    checklist: ["What did that last move attack?", "Which of my pieces has no defender?", "Which of theirs has none, and can I hit it with check?"],
    examples: [
      { ask: "White just grabbed the pawn on e5 with the knight. Nobody is guarding that knight. How do you punish it?", fen: "rnbqkbnr/pp1p1ppp/8/4N3/3pP3/8/PPP2PPP/RNBQKB1R b KQkq - 0 4", best: ["Qa5+"],
        why: "The queen checks the king and hits the loose knight along the fifth rank. White has to answer the check, then the knight goes.", arrows: [{ from: "a5", to: "e1", color: "red" }, { from: "a5", to: "e5", color: "green" }] },
      { ask: "White has just taken a free-looking pawn on e5. Find the move that attacks two things at once.", fen: "r1bqkbnr/pppp1ppp/8/4N3/2BnP3/8/PPPP1PPP/RNBQK2R b KQkq - 0 4", best: ["Qg5"],
        why: "The queen hits the loose knight on e5 and the pawn on g2 behind it. A free pawn is only free after you have checked the reply.", arrows: [{ from: "g5", to: "e5", color: "green" }, { from: "g5", to: "g2", color: "red" }] },
    ],
    practice: [{ theme: "hangingPiece", label: "Hanging pieces" }, { theme: "trappedPiece", label: "Trapped pieces" }],
  },
  {
    slug: "forks", title: "Forks", goal: "One move, two targets.",
    idea: [
      "A fork works because your opponent only gets one move back. Any piece can fork, but knights and pawns do it best: they attack bigger pieces and do not mind being looked at.",
      "To find knight forks, look at where the king and the big pieces stand. If two of them are on squares of the same colour, a knight may be able to touch both.",
    ],
    checklist: ["Are king and queen or rook on the same colour?", "Can a pawn step between two pieces?", "Does my fork come with check?"],
    examples: [
      { ask: "Black's king and rook stand on squares of the same colour. Where does the knight want to go?", fen: "1qr3k1/pp3ppp/8/3N4/8/8/PPP2PPP/3Q2K1 w - - 0 1", best: ["Ne7+"],
        why: "From e7 the knight checks the king and attacks the rook. The king must move, so the rook falls.", arrows: [{ from: "e7", to: "g8", color: "red" }, { from: "e7", to: "c8", color: "green" }] },
      { ask: "Black gave up a knight on e4 a move ago. Now win the piece back with the smallest unit on the board.", fen: "r1bqkb1r/pppp1ppp/2n5/4p3/2B1N3/5N2/PPPP1PPP/R1BQK2R b KQkq - 0 5", best: ["d5"],
        why: "The d-pawn attacks bishop and knight together. White can save only one of them. This trick shows up in many e4 e5 games.", arrows: [{ from: "d5", to: "c4", color: "green" }, { from: "d5", to: "e4", color: "green" }] },
    ],
    practice: [{ theme: "fork", label: "Forks" }, { theme: "discoveredAttack", label: "Discovered attacks" }],
  },
  {
    slug: "pins", title: "Pins", goal: "Attack what cannot move away.",
    idea: [
      "A pinned piece shields something more valuable. Pinning it is only step one. Step two is hitting it again, best of all with a pawn.",
      "Pins to the king are absolute: moving is illegal. Pins to the queen are not. The pinned piece may move anyway if it gets enough for the queen.",
    ],
    checklist: ["Can I attack the pinned piece again?", "Is a pawn able to hit it?", "Is this pin to the king, or only to the queen?"],
    examples: [
      { ask: "The knight on c6 is pinned to the king. Add an attacker, and pick the cheapest one.", fen: "r2qkbnr/ppp2ppp/2npb3/1B6/3PP3/5N2/PPP2PPP/RNBQK2R w KQkq - 0 1", best: ["d5"],
        why: "The pawn hits the pinned knight and the bishop on e6 at the same time. The knight is not allowed to leave.", arrows: [{ from: "b5", to: "e8", color: "red" }, { from: "d5", to: "c6", color: "green" }, { from: "d5", to: "e6", color: "green" }] },
      { ask: "Your knight on f3 is pinned to your queen. Is it really stuck? Look at Black's king.", fen: "rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5", best: ["Nxe5"],
        why: "If Black takes the queen, Bxf7+ Ke7 Nd5 is checkmate. If Black takes the knight, your queen takes the bishop on g4 and you are a pawn up.", arrows: [{ from: "c4", to: "f7", color: "red" }, { from: "d1", to: "g4", color: "green" }, { from: "c3", to: "d5", color: "red" }] },
    ],
    practice: [{ theme: "pin", label: "Pins" }, { theme: "deflection", label: "Deflection" }],
  },
  {
    slug: "attack-the-king", title: "Attacking the castled king", goal: "Know when a sacrifice is real.",
    idea: [
      "An attack needs more attackers than there are defenders near the king. Count them. If the knight on f6 has been chased away, h7 is often the weak spot.",
      "Do not sacrifice on hope. Look for checks first, then captures, and follow the king to every square it can reach.",
    ],
    checklist: ["How many of my pieces point at the king?", "Is the f6 (or f3) knight gone?", "What are all my checks?"],
    examples: [
      { ask: "Black's f6 knight has been pushed away and h7 is guarded only by the king. Your bishop, knight and queen are ready.", fen: "rnbq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 1", best: ["Bxh7+"],
        why: "The classic bishop sacrifice. If the king takes, Ng5+ follows and the queen heads for h5. The bishop on c1 guards g5, so the knight is safe there.", arrows: [{ from: "f3", to: "g5", color: "green" }, { from: "d1", to: "h5", color: "green" }, { from: "c1", to: "g5", color: "blue" }] },
      { ask: "The knight on e7 takes g8 and g6 away from the king. Mate in two.", fen: "3q1r1k/pp2Nppp/8/7Q/8/4R3/PP3PPP/6K1 w - - 0 1", best: ["Qxh7+"],
        why: "The king has to take, and Rh3 is mate. The rook owns the h-file and the knight covers g8 and g6.", arrows: [{ from: "e3", to: "h3", color: "green" }, { from: "h3", to: "h7", color: "red" }, { from: "e7", to: "g8", color: "blue" }, { from: "e7", to: "g6", color: "blue" }] },
    ],
    practice: [{ theme: "kingsideAttack", label: "Kingside attacks" }, { theme: "attraction", label: "Luring the king" }],
  },
  {
    slug: "king-safety", title: "King safety", goal: "Castle in time and give the king some air.",
    idea: [
      "A king in the centre is fine while the centre is closed. Once the e-file opens, every move spent elsewhere is a risk.",
      "After castling, the classic accident is the back rank: three healthy pawns and no way out. One quiet pawn move often saves the game.",
    ],
    checklist: ["Is my king on an open file?", "Does my king have an escape square?", "Do I need one more move before starting something?"],
    examples: [
      { ask: "Black's king and your queen share the open e-file, with only your knight between them. Move the knight to the most annoying square.", fen: "rnbqkb1r/pppp1ppp/5n2/4N3/8/8/PPPPQPPP/RNB1KB1R w KQkq - 3 5", best: ["Nc6+"],
        why: "The queen gives check from e2 while the knight attacks Black's queen. Black must deal with the check, so the queen is lost.", arrows: [{ from: "e2", to: "e8", color: "red" }, { from: "c6", to: "d8", color: "green" }] },
      { ask: "Your king has a square on h2. Black's king has nowhere to go. Finish it.", fen: "6k1/5ppp/8/8/8/7P/r4PP1/3R2K1 w - - 0 1", best: ["Rd8#"],
        why: "The pawns on f7, g7 and h7 wall in their own king. Had Black played a pawn to h6 earlier, this would only be a check.", arrows: [{ from: "d8", to: "g8", color: "red" }] },
    ],
    practice: [{ theme: "exposedKing", label: "Exposed kings" }, { theme: "backRankMate", label: "Back rank mates" }, { theme: "defensiveMove", label: "Defending" }],
  },
  {
    slug: "outposts", title: "Weak squares and outposts", goal: "Find a home no pawn can disturb.",
    idea: [
      "Pawns do not move backwards. When the pawns that could guard a square are gone or have passed it, that square is weak for good.",
      "A knight on such a square, backed by a pawn or piece, is an outpost. Before you settle in, trade off the pieces that could challenge it.",
    ],
    checklist: ["Which squares can their pawns never guard again?", "Which of their pieces still covers that square?", "Can I trade that piece first?"],
    examples: [
      { ask: "No black pawn can ever guard d5 again, but the knight on f6 still does. What comes first?", fen: "r2q1rk1/pp2bppp/3p1n2/4p1B1/P3P3/1PN5/2P2PPP/R2Q1RK1 w - - 0 1", best: ["Bxf6"],
        why: "Take the defender, then plant the knight on d5. Black is left with a bishop that can never challenge it, because d5 is a light square and that bishop runs on dark ones.", arrows: [{ from: "c3", to: "d5", color: "green" }] },
    ],
    practice: [{ theme: "quietMove", label: "Quiet moves" }, { theme: "middlegame", label: "Mixed middlegames" }],
  },
  {
    slug: "open-files", title: "Open files and rooks", goal: "Give your rooks a road and a destination.",
    idea: [
      "A rook behind its own pawns is asleep. Put it on a file with no pawns, and do it before the other side does.",
      "The file is the road, not the goal. The goal is usually the seventh rank, where the rook attacks pawns from the side and keeps the king at home.",
    ],
    checklist: ["Which file has no pawns?", "Can I get there first, or double up?", "Is there an entry square on the seventh rank?"],
    examples: [
      { ask: "You own the only open file. Where should the rook end up?", fen: "r5k1/pp3ppp/2p5/8/8/1P6/P1P2PPP/3R2K1 w - - 0 1", best: ["Rd7"],
        why: "On the seventh rank the rook attacks b7 and eyes f7. Black's rook gets stuck guarding pawns while yours is free.", arrows: [{ from: "d7", to: "b7", color: "green" }, { from: "d7", to: "f7", color: "green" }] },
    ],
    practice: [{ theme: "rookEndgame", label: "Rook endings" }, { theme: "backRankMate", label: "Back rank mates" }],
  },
  {
    slug: "bishops", title: "Good and bad bishops", goal: "Compare a bishop with the pawns around it.",
    idea: [
      "A bishop only ever sees half the board. If your pawns are fixed on its colour, it bumps into them. If their pawns are fixed on the other colour, your bishop cannot help attack them.",
      "Trade your bad bishop and their good one. And when their bishop cannot guard a colour, put your pieces there.",
    ],
    checklist: ["Which colour are the locked pawns on?", "Which bishop is staring at its own pawns?", "Is this trade helping them or me?"],
    examples: [
      { ask: "Black's pawns stand on dark squares and the bishop runs on light ones, so it can never guard them. Use that.", fen: "2b3k1/pp3p1p/3p2p1/2pPp3/2P1P3/1PNB4/P4PPP/6K1 w - - 0 1", best: ["Nb5"],
        why: "The knight attacks d6 and a7. Both are dark squares, so the bishop on c8 can only watch.", arrows: [{ from: "b5", to: "d6", color: "green" }, { from: "b5", to: "a7", color: "green" }] },
      { ask: "French structure. Black's bishop on c8 is shut in by the pawns on e6 and d5. Which black bishop is the good one, and what do you do about it?", fen: "rnbqk2r/pppnbppp/4p3/3pP1B1/3P4/2N5/PPP2PPP/R2QKBNR w KQkq - 1 6", best: ["Bxe7", "h4"],
        why: "Trading on e7 removes Black's good bishop and leaves the shut-in one on c8. Offering a pawn with h4 is a sharper way to play for the same dark squares.", arrows: [{ from: "c8", to: "e6", color: "red" }] },
    ],
    practice: [{ theme: "bishopEndgame", label: "Bishop endings" }, { theme: "middlegame", label: "Mixed middlegames" }],
  },
  {
    slug: "pawn-breaks", title: "Pawn breaks", goal: "Open the side where you are stronger.",
    idea: [
      "When the centre is locked and nothing seems to happen, look for the pawn move that hits the enemy chain. That is a break, and it is how your rooks and bishops wake up.",
      "Your pawns usually point at the side where you should play. Prepare the break with pieces, then push.",
    ],
    checklist: ["Which way do my pawns point?", "Which push attacks their pawn chain?", "Are my pieces ready for the lines it opens?"],
    examples: [
      { ask: "White has more space in the centre. The chain goes from d4 to e5. Hit it at the base.", fen: "rnbqkbnr/ppp2ppp/4p3/3pP3/3P4/8/PPP2PPP/RNBQKBNR b KQkq - 0 3", best: ["c5"],
        why: "The pawn on d4 holds up e5. Attack the base and White has to spend moves keeping the chain together.", arrows: [{ from: "c5", to: "d4", color: "green" }, { from: "d4", to: "e5", color: "red" }] },
      { ask: "King's Indian. The centre is locked and your pawns point at the kingside. The knight has just cleared the way. What now?", fen: "r1bq1rk1/pppnnpbp/3p2p1/3Pp3/2P1P3/2N1B3/PP2BPPP/R2QNRK1 b - - 4 10", best: ["f5"],
        why: "The f-pawn attacks e4 and opens a road for the rook on f8. From here Black goes for the king while White plays on the queenside.", arrows: [{ from: "f5", to: "e4", color: "green" }, { from: "f8", to: "f5", color: "blue" }] },
    ],
    practice: [{ theme: "advancedPawn", label: "Advanced pawns" }, { theme: "quietMove", label: "Quiet moves" }],
  },
  {
    slug: "trade-when-ahead", title: "Trading when ahead", goal: "Make your extra material matter more.",
    idea: [
      "One extra piece among ten is a small edge. One extra piece among two is the whole game. When you are ahead, trade pieces.",
      "Keep pawns on the board though: you need one to become a queen. If you are behind, do the opposite. Keep pieces, trade pawns.",
    ],
    checklist: ["Am I ahead? Then which trade can I offer?", "Is their queen their only counterplay?", "After the trade, do I still have pawns?"],
    examples: [
      { ask: "You are two pawns up on the queenside. The rooks face each other. Trade or avoid it?", fen: "3r4/p3kpp1/7p/8/8/7P/PP3PP1/3R2K1 w - - 0 1", best: ["Rxd8"],
        why: "Without rooks, Black has no activity left and your two queenside pawns face just one. You will make a passed pawn there. With rooks on, most of the advantage is gone.", arrows: [{ from: "b2", to: "b4", color: "green" }, { from: "a2", to: "a4", color: "green" }] },
      { ask: "You are a knight up and Black has just given a check. Checks are all Black has. End them.", fen: "6k1/2q2ppp/8/8/3N4/1Q5P/5PPK/8 w - - 0 1", best: ["Qg3"],
        why: "Block with an offer to trade queens. If Black takes, there is no attack left and you are simply a knight ahead.", arrows: [{ from: "g3", to: "c7", color: "green" }] },
    ],
    practice: [{ theme: "pawnEndgame", label: "Pawn endings" }, { theme: "defensiveMove", label: "Defending" }],
  },
  {
    slug: "into-the-endgame", title: "Into the endgame", goal: "Turn the king into a fighter.",
    idea: [
      "Once the queens are off, the king is a strong piece. Bring it to the centre early, in front of your passed pawn rather than behind it.",
      "In pawn endings, look at key squares. If your king reaches the squares two ranks ahead of the pawn, the pawn usually gets home.",
    ],
    checklist: ["Is it safe for my king to come out now?", "Is my king in front of my pawn?", "Which squares must my king reach?"],
    examples: [
      { ask: "King and pawn against king. Only going forward wins here. Which way?", fen: "4k3/8/8/4K3/4P3/8/8/8 w - - 0 1", best: ["Ke6", "Kd6", "Kf6"],
        why: "The king goes first and the pawn follows. With your king on the sixth rank in front of the pawn, Black cannot stop it. Any step back is only a draw.", arrows: [{ from: "e4", to: "e8", color: "green" }] },
    ],
    practice: [{ theme: "pawnEndgame", label: "Pawn endings" }, { theme: "rookEndgame", label: "Rook endings" }],
  },
];

export const lessonBySlug = (slug: string) => LESSONS.find((l) => l.slug === slug);
