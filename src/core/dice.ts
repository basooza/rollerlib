const DICE_REGEX = /^(\d+)d(\d+)([+-]\d+)?$/;

export function rollDice(expression: string): number {
  const match = expression.match(DICE_REGEX);
  if (!match) {
    throw new Error(`${expression} is not a valid dice expression`);
  }
  const numDice = Number.parseInt(match[1]!);
  const numSides = Number.parseInt(match[2]!);
  const modifier = match[3] ? Number.parseInt(match[3]) : 0;

  let total = 0;
  for (let i = 0; i < numDice; i++) {
    total += Math.floor(Math.random() * numSides) + 1;
  }
  return total + modifier;
}