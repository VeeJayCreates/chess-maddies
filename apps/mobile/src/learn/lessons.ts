export interface Arrow {
  from: string;
  to: string;
  tone?: 'good' | 'bad';
}

export type Goal = 'any' | 'check' | 'checkmate' | 'castle' | 'promote' | 'en-passant';

/** You always play White. */
export type Step =
  | { kind: 'read'; text: string; fen: string; arrows?: Arrow[] }
  /** Move as often as you like, without a reply, until every star is collected. */
  | { kind: 'collect'; text: string; fen: string; stars: string[]; done: string }
  /** One move, which has to do what was asked. */
  | { kind: 'move'; text: string; fen: string; goal: Goal | string[]; wrong: string; done: string };

export interface Lesson {
  id: string;
  title: string;
  blurb: string;
  piece: 'k' | 'q' | 'r' | 'b' | 'n' | 'p';
  steps: Step[];
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const LESSONS: readonly Lesson[] = [
  {
    id: 'goal', title: 'The aim of the game', blurb: 'Two armies, one king each', piece: 'k',
    steps: [
      { kind: 'read', fen: START, text: 'Chess is a battle between two armies. White moves first, then you take turns, moving one piece at a time.' },
      { kind: 'read', fen: START, text: 'Land on an enemy piece to capture it and take it off the board. You can never land on your own pieces.' },
      { kind: 'read', fen: 'R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', arrows: [{ from: 'a8', to: 'g8' }], text: 'You win by trapping the enemy king. Here the rook attacks it and it has nowhere to go. That is checkmate.' },
    ],
  },
  {
    id: 'rook', title: 'The rook', blurb: 'Straight lines, any distance', piece: 'r',
    steps: [
      { kind: 'collect', fen: '8/8/8/8/8/8/8/R7 w - - 0 1', stars: ['a7', 'g7'], text: 'The rook moves in straight lines, as far as you like. Tap it, then tap where it should go. Collect both stars.', done: 'Exactly. Up, down and sideways.' },
      { kind: 'collect', fen: '8/8/8/8/P7/8/8/R7 w - - 0 1', stars: ['a7'], text: "It can't jump. Your own pawn is in the way, so find a way round to the star.", done: 'You went around it. Only knights can jump.' },
      { kind: 'collect', fen: '8/8/8/3p3p/8/8/8/3R4 w - - 0 1', stars: ['d5', 'h5'], text: 'To capture, move onto an enemy piece. Take both pawns.', done: 'Both captured!' },
    ],
  },
  {
    id: 'bishop', title: 'The bishop', blurb: 'Diagonals only', piece: 'b',
    steps: [
      { kind: 'collect', fen: '8/8/8/8/8/8/8/2B5 w - - 0 1', stars: ['g5', 'e7'], text: 'The bishop moves diagonally, as far as you like. Collect the stars.', done: 'Well done.' },
      { kind: 'collect', fen: '8/8/8/8/2p5/8/8/3B4 w - - 0 1', stars: ['c4', 'f7'], text: 'A bishop stays on squares of one colour for the whole game. Capture the pawn, then reach the star.', done: 'All on light squares. Your other bishop looks after the dark ones.' },
    ],
  },
  {
    id: 'queen', title: 'The queen', blurb: 'The strongest piece', piece: 'q',
    steps: [
      { kind: 'collect', fen: '8/8/8/8/8/8/8/3Q4 w - - 0 1', stars: ['d7', 'g4', 'b4'], text: 'The queen moves like a rook and a bishop together: any direction, any distance. Collect the stars.', done: 'Nothing on the board is more powerful.' },
      { kind: 'collect', fen: '8/1p4p1/8/8/8/8/8/1Q6 w - - 0 1', stars: ['b7', 'g7'], text: 'Capture both pawns. It can be done in two moves.', done: 'Clean sweep.' },
    ],
  },
  {
    id: 'king', title: 'The king', blurb: 'Slow, but you must protect it', piece: 'k',
    steps: [
      { kind: 'collect', fen: '8/8/8/8/8/8/8/4K3 w - - 0 1', stars: ['e3', 'g4'], text: 'The king moves one square in any direction. Walk to the stars.', done: 'One step at a time.' },
      { kind: 'collect', fen: '8/8/8/8/4r3/8/8/3K4 w - - 0 1', stars: ['e4'], text: 'The king may never step onto an attacked square. This rook guards its row and column. Sneak up and capture it.', done: 'Safe all the way. An unprotected piece can be taken even by a king.' },
    ],
  },
  {
    id: 'knight', title: 'The knight', blurb: 'An L shape, and it jumps', piece: 'n',
    steps: [
      { kind: 'collect', fen: '8/8/8/8/8/8/8/1N6 w - - 0 1', stars: ['c3', 'e4', 'f6'], text: 'The knight moves in an L: two squares one way, then one to the side. Collect the stars.', done: "That's the hardest move in chess, and you've got it." },
      { kind: 'collect', fen: '8/8/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1', stars: ['f3'], text: 'It is the only piece that jumps over others. Bring a knight out over your pawns.', done: 'Straight over the top.' },
      { kind: 'collect', fen: '8/8/8/2p1p3/8/3N4/8/8 w - - 0 1', stars: ['c5', 'e5'], text: 'Capture both pawns. After the first, you may have to go round the long way.', done: 'Nicely planned.' },
    ],
  },
  {
    id: 'pawn', title: 'The pawn', blurb: 'Small steps forward', piece: 'p',
    steps: [
      { kind: 'collect', fen: '8/8/8/8/8/8/4P3/8 w - - 0 1', stars: ['e4', 'e5'], text: 'A pawn moves one square forward, and never back. On its first move it may go two. Collect the stars.', done: 'Forward only.' },
      { kind: 'collect', fen: '8/8/8/8/4p3/3p4/4P3/8 w - - 0 1', stars: ['d3', 'e4'], text: "Pawns capture one square diagonally forward, and can't capture straight ahead. Take both.", done: 'Right. Straight to move, diagonal to capture.' },
    ],
  },
  {
    id: 'promotion', title: 'Promotion', blurb: 'A pawn becomes a queen', piece: 'p',
    steps: [
      { kind: 'move', fen: '8/P7/8/8/8/2k5/8/K7 w - - 0 1', goal: 'promote', text: 'A pawn that reaches the far side becomes a queen, rook, bishop or knight. Move it to the last row and choose.', wrong: 'Move the pawn to the last row instead.', done: 'A new piece! Most of the time a queen is best.' },
      { kind: 'collect', fen: '8/8/8/P7/8/8/8/8 w - - 0 1', stars: ['a8'], text: 'Now walk this pawn all the way home.', done: 'This is why even a single extra pawn can win a game.' },
    ],
  },
  {
    id: 'values', title: 'What pieces are worth', blurb: 'Good and bad trades', piece: 'q',
    steps: [
      { kind: 'read', fen: START, text: 'Count a pawn as 1, a knight or bishop as 3, a rook as 5 and a queen as 9. The king is priceless.' },
      { kind: 'move', fen: '4k3/8/8/1q1R2p1/8/8/8/4K3 w - - 0 1', goal: ['d5b5'], text: 'Your rook can capture two different pieces. Take the more valuable one.', wrong: 'Look again. One of them is worth 9.', done: 'A queen is worth 9. The pawn was worth 1.' },
      { kind: 'move', fen: '4k3/2p5/3n4/8/8/8/3Q3r/4K3 w - - 0 1', goal: ['d2h2'], text: "Check whether a piece is protected before you take it. One of these captures would lose your queen.", wrong: 'The pawn would take your queen back. Find the piece nobody protects.', done: 'A free rook. The knight was protected by the pawn.' },
    ],
  },
  {
    id: 'check', title: 'Check', blurb: 'When a king is attacked', piece: 'r',
    steps: [
      { kind: 'move', fen: '4k3/8/8/8/8/8/8/R5K1 w - - 0 1', goal: 'check', text: 'Attacking the king is called check. Give check with your rook.', wrong: 'The rook has to attack the king along a row or column.', done: 'Check! Black has to deal with it straight away.' },
      { kind: 'move', fen: '4k3/8/8/8/8/8/8/r3K3 w - - 0 1', goal: 'any', text: 'Now you are in check. There are three ways out. The first is to move your king to safety.', wrong: '', done: 'Safe.' },
      { kind: 'move', fen: '4k3/8/8/8/8/8/3R1PPP/r5K1 w - - 0 1', goal: ['d2d1'], text: 'The second is to block. Your king is stuck behind its pawns, so put something in between.', wrong: 'Put your rook between the attacker and your king.', done: 'Blocked.' },
      { kind: 'move', fen: '4k3/8/8/8/8/2B5/5PPP/r5K1 w - - 0 1', goal: ['c3a1'], text: 'The third is to capture the attacker. This is often the best way.', wrong: 'That works, but you can do better: take the rook.', done: 'Problem solved, and you won a rook.' },
    ],
  },
  {
    id: 'checkmate', title: 'Checkmate', blurb: 'How to win', piece: 'k',
    steps: [
      { kind: 'move', fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', goal: 'checkmate', text: "Checkmate is a check with no way out, and it wins the game. The king is boxed in by its own pawns. Finish it.", wrong: 'Not yet. Attack the king along the last row.', done: 'Checkmate! This is called a back-rank mate.' },
      { kind: 'move', fen: '7k/R7/8/8/8/8/8/1R4K1 w - - 0 1', goal: 'checkmate', text: 'Two rooks work as a team. One already guards the seventh row. Use the other.', wrong: 'Leave the rook on the seventh row where it is, and check with the other one.', done: 'Checkmate. One rook attacks and the other cuts off the escape.' },
      { kind: 'move', fen: '7k/8/6K1/8/8/8/8/1Q6 w - - 0 1', goal: 'checkmate', text: 'A queen needs help from her king. Yours is close enough. Give checkmate.', wrong: 'The king could still escape. Try attacking along the last row.', done: 'Checkmate. The kings face off and the queen delivers.' },
    ],
  },
  {
    id: 'castling', title: 'Castling', blurb: 'Two pieces in one move', piece: 'r',
    steps: [
      { kind: 'move', fen: '4k3/8/8/8/8/8/5PPP/4K2R w K - 0 1', goal: 'castle', text: 'Castling hides your king and brings out a rook at once. Move your king two squares towards the rook.', wrong: 'Tap the king, then the square two steps to its right.', done: 'The rook hops over to the other side of the king.' },
      { kind: 'move', fen: '4k3/8/8/8/8/8/PPP5/R3K3 w Q - 0 1', goal: 'castle', text: 'It works on the other side too. The king still moves two squares.', wrong: 'Tap the king, then the square two steps to its left.', done: 'Well done.' },
      { kind: 'read', fen: '4kr2/8/8/8/8/8/6PP/4K2R w - - 0 1', arrows: [{ from: 'f8', to: 'f1', tone: 'bad' }], text: "You can't castle if that king or rook has moved, if pieces are in between, while in check, or across an attacked square like this one." },
    ],
  },
  {
    id: 'en-passant', title: 'En passant', blurb: 'The pawn trick people forget', piece: 'p',
    steps: [
      { kind: 'read', fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', arrows: [{ from: 'd7', to: 'd5', tone: 'bad' }], text: 'Black has just moved a pawn two squares, landing right beside yours. It slipped past the square your pawn attacks.' },
      { kind: 'move', fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', goal: 'en-passant', text: 'You may capture it as if it had moved only one square, but only straight away. Move diagonally behind it.', wrong: 'Move your pawn diagonally to the empty square behind the black pawn.', done: 'That is en passant, French for "in passing".' },
    ],
  },
  {
    id: 'stalemate', title: 'Stalemate and draws', blurb: 'When nobody wins', piece: 'k',
    steps: [
      { kind: 'read', fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', text: "Black isn't in check but has no legal move. That is stalemate, and the game is a draw. White was winning and threw it away." },
      { kind: 'move', fen: '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1', goal: 'checkmate', text: 'Win this one. Be careful not to leave Black without a move unless it is checkmate.', wrong: 'That is not checkmate. Bring the queen right next to the king, protected by yours.', done: 'Checkmate, not stalemate.' },
      { kind: 'read', fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1', text: 'A game is also drawn if both agree, if the same position comes up three times, or if too few pieces are left to checkmate.' },
    ],
  },
  {
    id: 'opening', title: 'Your first moves', blurb: 'A good start to any game', piece: 'n',
    steps: [
      { kind: 'move', fen: START, goal: ['e2e4', 'd2d4'], text: 'Start in the middle. Move the pawn in front of your king or queen two squares.', wrong: 'Choose one of the two middle pawns, and move it two squares.', done: 'You control the centre and opened a path for your pieces.' },
      { kind: 'move', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', goal: ['g1f3', 'b1c3'], text: 'Next, bring out a knight towards the middle.', wrong: 'Knights belong near the centre. Try f3 or c3.', done: 'Get each piece out before moving one twice.' },
      { kind: 'move', fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', goal: 'castle', text: 'Your knight and bishop are out. Now make your king safe.', wrong: 'Castle: move the king two squares towards the rook.', done: "A perfect start. You're ready to play a real game." },
    ],
  },
];
