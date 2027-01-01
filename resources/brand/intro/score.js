// The score in seconds, for the picture. melody.py has the same function for the sound.
export function seconds(score) {
  const at = ([beat]) => score.lead + beat * score.step;
  return {
    eye: at(score.eye),
    pieces: score.pieces.map(at),
    blink: score.blink.map(beat => at([beat])),
    name: score.name.map(at),
    end: score.end.map(at),
    // How far each part swings after it lands.
    bounce: 1,
  };
}
